import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { separar, type EscolhaCategoria, type Pedido, type Trabalho } from "./artigos-escrita";
import { prisma } from "./prisma";
import { STORAGE_DIR } from "./storage";

export type { EscolhaCategoria, Pedido } from "./artigos-escrita";

/// Os artigos da aba Artigos que a IA escreve, de um texto colado ou da
/// legenda de um vídeo do YouTube. O artigo nasce na hora, "gerando", e o
/// pedido vai para uma pasta de fila; quem escreve é um processo à parte
/// (`scripts/escrever-artigos.mjs`), que não morre quando o `next dev` se
/// reinicia — e ele se reinicia sozinho quando a memória passa do limite.

const FILA = path.join(STORAGE_DIR, "fila-artigos");
const TRAVA = path.join(FILA, "trabalhador");
const SCRIPT = path.join(process.cwd(), "scripts", "escrever-artigos.mjs");

const pedidoDe = (id: string) => path.join(FILA, `${id}.json`);
const parcialDe = (id: string) => path.join(FILA, `${id}.parcial`);

function trabalhadorVivo() {
  try {
    const pid = Number(fs.readFileSync(TRAVA, "utf8"));
    if (!pid) return false;
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/// Chama o trabalhador, se não houver um rodando. Solto do servidor: segue
/// vivo quando o Next cai.
function garantirTrabalhador() {
  if (trabalhadorVivo()) return;
  const filho = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", SCRIPT], {
    cwd: process.cwd(),
    env: process.env,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  filho.on("error", () => {});
  filho.unref();
}

/// Põe o artigo na fila. Ele já existe no banco, "gerando".
export function enfileirar(id: string, pedido: Pedido, categoria: EscolhaCategoria) {
  fs.mkdirSync(FILA, { recursive: true });
  fs.rmSync(parcialDe(id), { force: true });
  const trabalho: Trabalho = { id, pedido, categoria };
  fs.writeFileSync(pedidoDe(id), JSON.stringify(trabalho));
  garantirTrabalhador();
}

/// O que já foi escrito de um artigo em geração, sem o cabeçalho. `naFila`
/// quando ainda espera outro terminar. `null` se ele não está na fila.
export function parcial(id: string): { texto: string; naFila: boolean } | null {
  if (!fs.existsSync(pedidoDe(id))) return null;
  let bruto: string;
  try {
    bruto = fs.readFileSync(parcialDe(id), "utf8");
  } catch {
    return { texto: "", naFila: true };
  }
  return { texto: separar(bruto).corpo, naFila: false };
}

/// Artigo "gerando" sem pedido na fila nunca vai terminar. E pedido na fila
/// sem trabalhador (o computador desligou no meio, por exemplo) volta a
/// andar sozinho.
export async function marcarInterrompidos() {
  const presos = await prisma.artigoAvulso.findMany({
    where: { estado: "gerando" },
    select: { id: true },
  });
  if (!presos.length) return;
  const perdidos = presos.filter((a) => !fs.existsSync(pedidoDe(a.id))).map((a) => a.id);
  if (perdidos.length) {
    await prisma.artigoAvulso.updateMany({
      where: { id: { in: perdidos }, estado: "gerando" },
      data: { estado: "erro", erro: "Interrompido no meio. Tenta de novo?" },
    });
  }
  if (perdidos.length < presos.length) garantirTrabalhador();
}

/// Apagar o artigo tira o pedido da fila (se já estiver sendo escrito, o
/// trabalhador termina e não acha mais onde gravar).
export function tirarDaFila(id: string) {
  fs.rmSync(pedidoDe(id), { force: true });
}
