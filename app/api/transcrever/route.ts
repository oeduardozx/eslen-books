import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { transcrever } from "@/lib/transcrever";

export const runtime = "nodejs";

/// Até ~10 minutos de fala (Float32 a 16 kHz são 64 KB por segundo).
const MAXIMO = 40 * 1024 * 1024;

/// Transcreve um ditado: o corpo são as amostras do áudio (Float32, mono,
/// 16 kHz), já decodificadas pelo navegador. Responde `{ texto }`.
export async function POST(request: Request) {
  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.byteLength < 16000 * 4 * 0.3) {
    return NextResponse.json({ texto: "" });
  }
  if (audio.byteLength > MAXIMO) {
    return NextResponse.json({ erro: "Áudio longo demais — dite em partes." }, { status: 413 });
  }
  const arquivo = path.join(os.tmpdir(), `ditado-${randomUUID()}.f32`);
  await writeFile(arquivo, audio);
  try {
    return NextResponse.json({ texto: await transcrever(arquivo) });
  } catch (e) {
    return NextResponse.json(
      { erro: e instanceof Error ? `Não deu para transcrever: ${e.message}` : "Não deu para transcrever." },
      { status: 500 },
    );
  } finally {
    await rm(arquivo, { force: true });
  }
}
