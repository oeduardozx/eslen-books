// Escreve os artigos da aba Artigos que estão na fila, um por vez.
//
// Roda num processo à parte, solto do Next: o `next dev` se reinicia sozinho
// (quando a memória passa do limite, quando o next.config muda, quando o app
// fecha), e um artigo de vídeo longo leva minutos. Aqui ele termina mesmo
// assim. O servidor põe o pedido na pasta da fila e chama este script; o
// script lê o banco direto, pelo mesmo SQLite.
//
// A pasta da fila (storage/fila-artigos):
//   <id>.json      o pedido — sai quando o artigo fica pronto ou dá erro
//   <id>.parcial   o que a IA já escreveu, para a tela ir mostrando
//   trabalhador    o PID deste processo; garante um só por vez

import Database from "better-sqlite3";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chaveCategoria, finalizar, montarPrompt, sistemaDo } from "../lib/artigos-escrita.ts";
import { gerar } from "../lib/parceiro.ts";

// Chamado pelo servidor, o script se relança solto e sai na hora: assim o
// processo que escreve fica sem pai, e fechar o app (que derruba o servidor
// e tudo o que ele abriu) não leva a escrita junto.
if (!process.argv.includes("--solto")) {
  spawn(
    process.execPath,
    [...process.execArgv, fileURLToPath(import.meta.url), "--solto"],
    { cwd: process.cwd(), env: process.env, detached: true, stdio: "ignore", windowsHide: true },
  ).unref();
  process.exit(0);
}

const raiz = process.cwd();
const FILA = path.join(process.env.STORAGE_DIR ?? path.join(raiz, "storage"), "fila-artigos");
const TRAVA = path.join(FILA, "trabalhador");
const LOG = path.join(FILA, "trabalhador.log");

fs.mkdirSync(FILA, { recursive: true });

function registrar(...partes) {
  const linha = `${new Date().toISOString()} ${partes.join(" ")}\n`;
  try {
    fs.appendFileSync(LOG, linha);
  } catch {}
}

function vivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

/// Só um trabalhador por vez. Trava de outro que morreu sem soltar não vale.
function travar() {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      fs.writeFileSync(TRAVA, String(process.pid), { flag: "wx" });
      return true;
    } catch {
      const dono = Number(fs.readFileSync(TRAVA, "utf8"));
      if (dono && dono !== process.pid && vivo(dono)) return false;
      fs.rmSync(TRAVA, { force: true });
    }
  }
  return false;
}

function soltar() {
  try {
    if (Number(fs.readFileSync(TRAVA, "utf8")) === process.pid) fs.rmSync(TRAVA, { force: true });
  } catch {}
}

function proximo() {
  const pedidos = fs
    .readdirSync(FILA)
    .filter((n) => n.endsWith(".json"))
    .map((n) => ({ n, t: fs.statSync(path.join(FILA, n)).mtimeMs }))
    .sort((a, b) => a.t - b.t);
  return pedidos[0] ? path.join(FILA, pedidos[0].n) : null;
}

const url = (process.env.DATABASE_URL ?? "file:./dev.db").replace(/^file:/, "");
const db = new Database(path.resolve(raiz, url));
db.pragma("busy_timeout = 10000");

// O Prisma guarda data como texto ISO com "+00:00".
const agora = () => new Date().toISOString().replace("Z", "+00:00");

function categoriaPelaIA(nome) {
  if (!nome) return null;
  const todas = db.prepare("SELECT id, nome FROM CategoriaArtigo").all();
  const igual = todas.find((c) => chaveCategoria(c.nome) === chaveCategoria(nome));
  if (igual) return igual.id;
  const { maior } = db.prepare("SELECT MAX(ordem) AS maior FROM CategoriaArtigo").get();
  const id = randomUUID();
  db.prepare(
    "INSERT INTO CategoriaArtigo (id, nome, ordem, criadaEm) VALUES (?, ?, ?, ?)",
  ).run(id, (nome[0].toLocaleUpperCase("pt-BR") + nome.slice(1)).slice(0, 40), (maior ?? 0) + 1, agora());
  return id;
}

async function escrever(arquivo) {
  const trabalho = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  const { id, pedido, categoria } = trabalho;
  const parcial = path.join(FILA, `${id}.parcial`);

  const existe = db.prepare("SELECT estado FROM ArtigoAvulso WHERE id = ?").get(id);
  if (!existe || existe.estado !== "gerando") {
    // Apagado (ou refeito por outro caminho) enquanto esperava.
    fs.rmSync(arquivo, { force: true });
    return;
  }

  // Trabalhador que morre no meio (o Windows sem memória derruba o processo)
  // é chamado de novo pelo servidor a cada 2 s — e cada tentativa pesa mais
  // na memória. Na terceira, desiste e diz o motivo.
  const tentativas = (trabalho.tentativas ?? 0) + 1;
  if (tentativas > 3) {
    registrar("desiste", id, "três tentativas interrompidas");
    db.prepare(
      "UPDATE ArtigoAvulso SET estado = 'erro', erro = ?, atualizadoEm = ? WHERE id = ?",
    ).run(
      "O computador ficou sem memória no meio (tentei 3 vezes). Feche alguns programas e clique em Tentar de novo.",
      agora(),
      id,
    );
    fs.rmSync(arquivo, { force: true });
    fs.rmSync(parcial, { force: true });
    return;
  }
  fs.writeFileSync(arquivo, JSON.stringify({ ...trabalho, tentativas }));

  registrar("começa", id, pedido.tipo, `(tentativa ${tentativas})`);
  fs.writeFileSync(parcial, "");
  let texto = "";
  let gravado = 0;
  const gravar = () => {
    gravado = Date.now();
    try {
      fs.writeFileSync(parcial, texto);
    } catch {}
  };

  try {
    const nomes = categoria.ia
      ? db.prepare("SELECT nome FROM CategoriaArtigo ORDER BY ordem").all().map((c) => c.nome)
      : null;
    const resultado = await gerar(montarPrompt(pedido, nomes), sistemaDo(pedido), {
      aoTexto: (pedaco) => {
        texto += pedaco;
        if (Date.now() - gravado > 700) gravar();
      },
    });
    if (!resultado.texto) throw new Error(resultado.erro ?? "A IA não respondeu.");

    const pronto = finalizar(resultado.texto, pedido);
    const categoriaId = categoria.ia ? categoriaPelaIA(pronto.categoria) : categoria.id;
    db.prepare(
      `UPDATE ArtigoAvulso SET estado = 'pronto', erro = NULL, conteudo = ?,
         titulo = COALESCE(?, titulo), resumo = COALESCE(?, resumo),
         idiomaOriginal = ?, categoriaId = ?, atualizadoEm = ?
       WHERE id = ?`,
    ).run(
      pronto.conteudo,
      pronto.titulo,
      pronto.resumo,
      pronto.idiomaOriginal,
      categoriaId,
      agora(),
      id,
    );
    registrar("pronto", id, `${pronto.conteudo.length} caracteres`);
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    registrar("erro", id, erro);
    db.prepare(
      "UPDATE ArtigoAvulso SET estado = 'erro', erro = ?, atualizadoEm = ? WHERE id = ?",
    ).run(erro.slice(0, 500), agora(), id);
  } finally {
    fs.rmSync(arquivo, { force: true });
    fs.rmSync(parcial, { force: true });
  }
}

if (travar()) {
  try {
    // Depois de soltar a trava, olha a fila mais uma vez: um pedido pode ter
    // chegado no instante em que este trabalhador ia embora — e o que o
    // servidor chamou já tinha desistido, vendo a trava ocupada.
    for (;;) {
      let arquivo;
      while ((arquivo = proximo())) await escrever(arquivo);
      soltar();
      if (!proximo() || !travar()) break;
    }
  } finally {
    soltar();
    db.close();
  }
}
