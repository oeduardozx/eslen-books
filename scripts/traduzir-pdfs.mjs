// Traduz os PDFs da aba Traduzir que estão na fila, um por vez.
//
// Roda num processo à parte, solto do Next, como o que escreve os artigos:
// um PDF longo leva vários minutos, e o `next dev` se reinicia sozinho no
// meio do caminho. O servidor põe o pedido na pasta da fila e chama este
// script; o script lê e grava o banco direto, pelo mesmo SQLite.
//
// A pasta da fila (storage/fila-traducoes):
//   <id>.json      o pedido — sai quando a tradução fica pronta ou dá erro
//   trabalhador    o PID deste processo; garante um só por vez
//
// A pasta de cada tradução (storage/traducoes/<id>):
//   original.pdf   o que a pessoa mandou
//   pedacos.json   como o PDF foi dividido para a IA
//   partes/<n>.md  cada pedaço já traduzido: parar no meio não perde nada,
//                  e "Tentar de novo" continua de onde parou
//   traduzido.md   o texto inteiro, em Markdown
//   traduzido.pdf  o PDF em português

import Database from "better-sqlite3";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { textoLegivel } from "../lib/legibilidade.ts";
import { gerar } from "../lib/parceiro.ts";
import { montarPdf } from "../lib/pdf-traduzido.ts";
import {
  REFORCO,
  SISTEMA,
  completa,
  juntar,
  letras,
  limpar,
  pedidoDoPedaco,
  planejar,
  tirarCabecalhos,
  tituloDo,
} from "../lib/traducao.ts";

/// O modelo da tradução: o Sonnet mais novo que o Claude Code instalado
/// conhece (pelo apelido).
const MODELO = "sonnet";

// Chamado pelo servidor, o script se relança solto e sai na hora: assim o
// processo que traduz fica sem pai, e fechar o app não leva a tradução junto.
if (!process.argv.includes("--solto")) {
  spawn(
    process.execPath,
    [...process.execArgv, fileURLToPath(import.meta.url), "--solto"],
    { cwd: process.cwd(), env: process.env, detached: true, stdio: "ignore", windowsHide: true },
  ).unref();
  process.exit(0);
}

const raiz = process.cwd();
const STORAGE = process.env.STORAGE_DIR ?? path.join(raiz, "storage");
const FILA = path.join(STORAGE, "fila-traducoes");
const TRADUCOES = path.join(STORAGE, "traducoes");
const TRAVA = path.join(FILA, "trabalhador");
const LOG = path.join(FILA, "trabalhador.log");

/// Dois pedaços ao mesmo tempo: quase metade do tempo, sem gastar o limite
/// do Pro de uma vez.
const SIMULTANEOS = 2;

fs.mkdirSync(FILA, { recursive: true });

function registrar(...partes) {
  const linha = `${new Date().toISOString()} ${partes.join(" ")}\n`;
  try {
    fs.appendFileSync(LOG, linha);
  } catch {}
}

// Sem terminal para ver o erro: o que derrubar o processo fica no log.
process.on("uncaughtException", (e) => {
  registrar("caiu", e?.stack ?? String(e));
  process.exit(1);
});
process.on("unhandledRejection", (e) => registrar("promessa rejeitada", e?.stack ?? String(e)));
process.on("exit", (codigo) => codigo && registrar("sai", process.pid, `código ${codigo}`));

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

const existe = (id) =>
  db.prepare("SELECT estado FROM Traducao WHERE id = ?").get(id)?.estado === "traduzindo";

/// O texto da página, ou `null` quando não há texto que sirva — página
/// escaneada, ou de fonte embaralhada: mandar "|$#%" só faz a IA inventar.
async function textoDaPagina(doc, n) {
  const conteudo = await (await doc.getPage(n)).getTextContent();
  const texto = conteudo.items
    .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : ""))
    .join("")
    .replace(/[ \t]+/g, " ")
    .trim();
  return textoLegivel(texto) ? texto : null;
}

/// A página como foto, para a IA ler: 1600px de largura, como a do
/// parceiro de leitura — nítido para letra miúda, leve para mandar.
async function fotoDaPagina(doc, n) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(1600 / base.width, 3) });
  const { canvas } = doc.canvasFactory.create(Math.ceil(vp.width), Math.ceil(vp.height));
  await page.render({ canvas, viewport: vp, background: "#ffffff" }).promise;
  return { dados: canvas.toBuffer("image/jpeg", 85).toString("base64"), tipo: "image/jpeg" };
}

/// Um pedido à IA. Tenta duas vezes; login vencido e limite do plano não
/// adiantam repetir.
async function pedir(prompt, imagens, onde) {
  for (let tentativa = 1; ; tentativa++) {
    const resultado = await gerar(prompt, SISTEMA, { imagens, esforco: "medium", modelo: MODELO });
    if (!resultado.erro) return limpar(resultado.texto);
    if (tentativa >= 2 || /login|limite|não achei|recusou/i.test(resultado.erro)) {
      throw new Error(resultado.erro);
    }
    registrar("tenta de novo", onde, resultado.erro);
  }
}

/// O texto original de um pedaço, para medir a tradução contra ele.
const originalDo = (pedaco, textos) =>
  pedaco.imagem ? "" : textos.slice(pedaco.de - 1, pedaco.ate).filter(Boolean).join("\n");

/// Um pedaço traduzido — inteiro. Tradução que volta bem menor que o
/// original (a IA encurtou ou pulou frases) é pedida de novo, com o aviso; se
/// ainda vier curta, o pedaço vai uma página por vez. Fica a mais completa.
async function traduzirPedaco(doc, pedaco, textos) {
  const total = doc.numPages;
  const onde = `págs ${pedaco.de}-${pedaco.ate}`;
  const prompt = pedidoDoPedaco(pedaco, textos, total);
  const imagens = pedaco.imagem ? [await fotoDaPagina(doc, pedaco.de)] : [];
  const original = originalDo(pedaco, textos);

  let melhor = await pedir(prompt, imagens, onde);
  if (pedaco.imagem || completa(original, melhor)) return melhor;

  registrar("curta", onde, `${letras(melhor)} de ${letras(original)} letras — pede de novo`);
  const segunda = await pedir(`${prompt}\n\n${REFORCO}`, [], onde);
  if (letras(segunda) > letras(melhor)) melhor = segunda;
  if (completa(original, melhor) || pedaco.de === pedaco.ate) return melhor;

  registrar("curta", onde, "de novo — vai uma página por vez");
  const paginas = [];
  for (let n = pedaco.de; n <= pedaco.ate; n++) {
    const sozinha = { de: n, ate: n, imagem: false };
    paginas.push(await pedir(pedidoDoPedaco(sozinha, textos, total), [], `pág ${n}`));
  }
  const porPagina = juntar(paginas);
  return letras(porPagina) > letras(melhor) ? porPagina : melhor;
}

async function traduzir(arquivo) {
  const { id } = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  const linha = db.prepare("SELECT nome, estado FROM Traducao WHERE id = ?").get(id);
  if (!linha || linha.estado !== "traduzindo") {
    // Apagada enquanto esperava.
    fs.rmSync(arquivo, { force: true });
    return;
  }

  const pasta = path.join(TRADUCOES, id);
  const partes = path.join(pasta, "partes");
  const parteDe = (i) => path.join(partes, `${String(i).padStart(4, "0")}.md`);
  registrar("começa", id, `pid ${process.pid}`);

  let tarefa;
  try {
    fs.mkdirSync(partes, { recursive: true });
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    tarefa = pdfjs.getDocument({
      data: new Uint8Array(fs.readFileSync(path.join(pasta, "original.pdf"))),
      disableFontFace: true,
      useSystemFonts: false,
    });
    const doc = await tarefa.promise;
    const total = doc.numPages;

    const lidos = [];
    for (let n = 1; n <= total; n++) lidos.push(await textoDaPagina(doc, n));
    const textos = tirarCabecalhos(lidos);

    // A divisão fica guardada: ao continuar, cada parte pronta tem de cair
    // no mesmo pedaço de antes.
    const arquivoPedacos = path.join(pasta, "pedacos.json");
    let pedacos;
    try {
      pedacos = JSON.parse(fs.readFileSync(arquivoPedacos, "utf8"));
    } catch {
      pedacos = planejar(textos);
      fs.writeFileSync(arquivoPedacos, JSON.stringify(pedacos));
    }

    const paginasDo = (p) => p.ate - p.de + 1;
    // Falta o pedaço que não foi traduzido e o que foi, mas voltou curto
    // (de antes da conferência de tamanho): "Refazer" completa os dois.
    const pronto = (i) =>
      fs.existsSync(parteDe(i)) &&
      completa(originalDo(pedacos[i], textos), fs.readFileSync(parteDe(i), "utf8"));
    const faltam = pedacos.map((_, i) => i).filter((i) => !pronto(i));
    let feitas = pedacos.reduce((s, p, i) => s + (faltam.includes(i) ? 0 : paginasDo(p)), 0);
    db.prepare("UPDATE Traducao SET paginas = ?, feitas = ?, atualizadoEm = ? WHERE id = ?").run(
      total,
      feitas,
      agora(),
      id,
    );

    let falha = null;
    const vez = async () => {
      for (let i = faltam.shift(); i !== undefined && !falha; i = faltam.shift()) {
        if (!existe(id)) {
          falha = new Error("apagada");
          return;
        }
        try {
          const texto = await traduzirPedaco(doc, pedacos[i], textos);
          fs.writeFileSync(parteDe(i), texto);
          feitas += paginasDo(pedacos[i]);
          db.prepare("UPDATE Traducao SET feitas = ?, atualizadoEm = ? WHERE id = ?").run(
            feitas,
            agora(),
            id,
          );
        } catch (e) {
          falha ??= e;
        }
      }
    };
    await Promise.all(Array.from({ length: SIMULTANEOS }, vez));
    if (falha) throw falha;

    const markdown = juntar(pedacos.map((_, i) => fs.readFileSync(parteDe(i), "utf8")));
    if (!markdown.trim()) throw new Error("A IA não achou texto para traduzir nesse PDF.");
    const titulo = tituloDo(markdown);
    fs.writeFileSync(path.join(pasta, "traduzido.md"), markdown);
    const pdf = await montarPdf(markdown, { titulo: titulo ?? linha.nome, nome: linha.nome });
    fs.writeFileSync(path.join(pasta, "traduzido.pdf"), pdf);

    db.prepare(
      `UPDATE Traducao SET estado = 'pronto', erro = NULL, titulo = ?, feitas = paginas,
         atualizadoEm = ? WHERE id = ?`,
    ).run(titulo, agora(), id);
    registrar("pronto", id, `${total} páginas, ${markdown.length} caracteres`);
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    registrar("erro", id, erro);
    // Apagada no meio: não há mais onde gravar.
    if (erro !== "apagada") {
      db.prepare(
        "UPDATE Traducao SET estado = 'erro', erro = ?, atualizadoEm = ? WHERE id = ?",
      ).run(
        /Invalid PDF|PDF header/i.test(erro)
          ? "Não consegui abrir esse PDF. Ele está inteiro?"
          : erro.slice(0, 500),
        agora(),
        id,
      );
    }
  } finally {
    fs.rmSync(arquivo, { force: true });
    await tarefa?.destroy().catch(() => {});
  }
}

if (travar()) {
  try {
    // Depois de soltar a trava, olha a fila mais uma vez: um pedido pode ter
    // chegado no instante em que este trabalhador ia embora.
    for (;;) {
      let arquivo;
      while ((arquivo = proximo())) await traduzir(arquivo);
      soltar();
      if (!proximo() || !travar()) break;
    }
  } finally {
    soltar();
    db.close();
  }
}
