// Transcreve fala com o Whisper, aqui na máquina, sem chave — o ditado do
// Zen e do Firefox, que não reconhecem fala sozinhos (ver
// app/componentes/useDitado.ts).
//
// Roda como processo à parte do Next (lib/transcrever.ts o abre e fecha): o
// modelo ocupa algumas centenas de MB, e o `next dev` daqui já anda no limite
// de memória. Conversa por linhas de JSON: lê `{"id","arquivo"}` na entrada —
// `arquivo` com amostras Float32, mono, 16 kHz — e responde `{"id","texto"}`
// ou `{"id","erro"}` na saída.
import { readFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { env, pipeline } from "@huggingface/transformers";

/// O "small" multilíngue: o "base" erra demais em português, e os maiores
/// demoram demais no processador. Baixa uma vez (~250 MB) para storage/modelos.
const MODELO = "onnx-community/whisper-small";
env.cacheDir = path.join(process.cwd(), "storage", "modelos");

let transcrever = null;
async function carregar() {
  transcrever ??= pipeline("automatic-speech-recognition", MODELO, { dtype: "q8", device: "cpu" });
  return transcrever;
}

const responder = (dado) => process.stdout.write(`${JSON.stringify(dado)}\n`);

// Pedidos um de cada vez, na ordem.
let fila = Promise.resolve();
readline.createInterface({ input: process.stdin }).on("line", (linha) => {
  let pedido;
  try {
    pedido = JSON.parse(linha);
  } catch {
    return;
  }
  fila = fila.then(async () => {
    try {
      const bruto = await readFile(pedido.arquivo);
      const amostras = new Float32Array(bruto.buffer, bruto.byteOffset, Math.floor(bruto.byteLength / 4));
      const asr = await carregar();
      const saida = await asr(amostras, {
        language: "portuguese",
        task: "transcribe",
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const texto = (Array.isArray(saida) ? saida.map((s) => s.text).join(" ") : saida.text).trim();
      responder({ id: pedido.id, texto });
    } catch (e) {
      responder({ id: pedido.id, erro: e instanceof Error ? e.message : String(e) });
    }
  });
});

// Avisa que está de pé e já começa a carregar o modelo.
responder({ pronto: true });
carregar().catch((e) => responder({ erroAoCarregar: e instanceof Error ? e.message : String(e) }));
