import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./prisma";
import { STORAGE_DIR } from "./storage";

/// Os PDFs da aba Traduzir. A tradução nasce na hora, "traduzindo", e o
/// pedido vai para uma pasta de fila; quem traduz é um processo à parte
/// (`scripts/traduzir-pdfs.mjs`), que não morre quando o `next dev` se
/// reinicia. Mesmo esquema dos artigos da IA (lib/artigos-avulsos.ts).

const FILA = path.join(STORAGE_DIR, "fila-traducoes");
const TRAVA = path.join(FILA, "trabalhador");
const SCRIPT = path.join(process.cwd(), "scripts", "traduzir-pdfs.mjs");

const pedidoDe = (id: string) => path.join(FILA, `${id}.json`);

/// Onde ficam o original, as partes traduzidas e o PDF em português.
export const pastaDaTraducao = (id: string) => path.join(STORAGE_DIR, "traducoes", id);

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

/// Põe a tradução na fila. Ela já existe no banco, "traduzindo", e o
/// original já está na pasta dela.
export function enfileirar(id: string) {
  fs.mkdirSync(FILA, { recursive: true });
  fs.writeFileSync(pedidoDe(id), JSON.stringify({ id }));
  garantirTrabalhador();
}

/// Tradução "traduzindo" sem pedido na fila nunca vai terminar. E pedido na
/// fila sem trabalhador (o computador desligou no meio, por exemplo) volta a
/// andar sozinho — do pedaço em que parou.
export async function marcarInterrompidas() {
  const presas = await prisma.traducao.findMany({
    where: { estado: "traduzindo" },
    select: { id: true },
  });
  if (!presas.length) return;
  const perdidas = presas.filter((t) => !fs.existsSync(pedidoDe(t.id))).map((t) => t.id);
  if (perdidas.length) {
    await prisma.traducao.updateMany({
      where: { id: { in: perdidas }, estado: "traduzindo" },
      data: { estado: "erro", erro: "Interrompida no meio. Tenta de novo?" },
    });
  }
  if (perdidas.length < presas.length) garantirTrabalhador();
}

/// Apagar tira o pedido da fila e os arquivos do disco. Se ela estiver sendo
/// traduzida, o trabalhador percebe no pedaço seguinte e larga.
export async function apagarArquivos(id: string) {
  fs.rmSync(pedidoDe(id), { force: true });
  await fs.promises.rm(pastaDaTraducao(id), { recursive: true, force: true }).catch(() => {});
}
