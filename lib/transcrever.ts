import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import readline from "node:readline";

/// Abre o transcritor (scripts/transcritor.mjs) quando chega o primeiro
/// áudio e o fecha depois de alguns minutos sem uso, devolvendo a memória.

const PARADO_POR = 5 * 60_000;
/// A primeira vez baixa o modelo; depois, um minuto de fala leva segundos.
const ESPERA_MAXIMA = 10 * 60_000;

type Transcritor = {
  processo: ChildProcessWithoutNullStreams;
  pendentes: Map<string, { ok: (texto: string) => void; falha: (e: Error) => void }>;
  relogio: ReturnType<typeof setTimeout> | null;
};

const estado = globalThis as { __transcritor?: Transcritor | null };

function abrir(): Transcritor {
  if (estado.__transcritor) return estado.__transcritor;
  const processo = spawn(process.execPath, [path.join(process.cwd(), "scripts", "transcritor.mjs")], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  const t: Transcritor = { processo, pendentes: new Map(), relogio: null };
  readline.createInterface({ input: processo.stdout }).on("line", (linha) => {
    let dado: { id?: string; texto?: string; erro?: string; erroAoCarregar?: string };
    try {
      dado = JSON.parse(linha);
    } catch {
      return;
    }
    if (dado.erroAoCarregar) console.error("Transcritor não carregou o modelo:", dado.erroAoCarregar);
    const pendente = dado.id ? t.pendentes.get(dado.id) : undefined;
    if (!pendente || !dado.id) return;
    t.pendentes.delete(dado.id);
    if (dado.erro) pendente.falha(new Error(dado.erro));
    else pendente.ok(dado.texto ?? "");
  });
  processo.stderr.on("data", (d: Buffer) => console.error("[transcritor]", d.toString().trim()));
  processo.on("exit", () => {
    for (const p of t.pendentes.values()) p.falha(new Error("O transcritor fechou no meio."));
    if (estado.__transcritor === t) estado.__transcritor = null;
  });
  estado.__transcritor = t;
  return t;
}

/// Transcreve o áudio do arquivo (Float32, mono, 16 kHz). Se o transcritor
/// cair — com a memória do Windows no fim, ele cai ao carregar o modelo —,
/// abre outro e tenta mais uma vez.
export async function transcrever(arquivo: string): Promise<string> {
  try {
    return await pedir(arquivo);
  } catch (e) {
    if (!(e instanceof Error) || !/fechou no meio/.test(e.message)) throw e;
    return pedir(arquivo);
  }
}

function pedir(arquivo: string): Promise<string> {
  const t = abrir();
  if (t.relogio) clearTimeout(t.relogio);
  const id = randomUUID();
  return new Promise<string>((ok, falha) => {
    const limite = setTimeout(() => {
      t.pendentes.delete(id);
      falha(new Error("A transcrição demorou demais."));
    }, ESPERA_MAXIMA);
    t.pendentes.set(id, {
      ok: (texto) => {
        clearTimeout(limite);
        ok(texto);
      },
      falha: (e) => {
        clearTimeout(limite);
        falha(e);
      },
    });
    t.processo.stdin.write(`${JSON.stringify({ id, arquivo })}\n`);
  }).finally(() => {
    if (t.pendentes.size === 0) {
      t.relogio = setTimeout(() => t.processo.kill(), PARADO_POR);
    }
  });
}
