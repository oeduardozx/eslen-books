import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { pastaDaTraducao } from "@/lib/traducoes";

/// O PDF traduzido (ou, com `?original=1`, o que foi enviado). Com
/// `?baixar=1` vem como download, com o nome do título em português.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(request.url);
  const original = url.searchParams.get("original") === "1";
  const baixar = url.searchParams.get("baixar") === "1";

  const traducao = await prisma.traducao.findUnique({
    where: { id },
    select: { nome: true, titulo: true, estado: true },
  });
  if (!traducao) {
    return NextResponse.json({ erro: "Tradução não encontrada." }, { status: 404 });
  }
  if (!original && traducao.estado !== "pronto") {
    return NextResponse.json({ erro: "A tradução ainda não ficou pronta." }, { status: 409 });
  }

  const caminho = path.join(pastaDaTraducao(id), original ? "original.pdf" : "traduzido.pdf");
  let tamanho: number;
  try {
    tamanho = (await stat(caminho)).size;
  } catch {
    return NextResponse.json({ erro: "O arquivo não está mais no disco." }, { status: 410 });
  }

  const nome = original
    ? `${traducao.nome}.pdf`
    : `${(traducao.titulo ?? traducao.nome)
        .replace(/\s*:\s*/g, " - ")
        .replace(/[\\/*?"<>|]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()} (PT-BR).pdf`;
  // Nome com acento vai no filename*; o filename simples é a reserva.
  const disposicao = `${baixar ? "attachment" : "inline"}; filename="${nome.replace(
    /[^\x20-\x7e]/g,
    "_",
  )}"; filename*=UTF-8''${encodeURIComponent(nome)}`;

  const stream = Readable.toWeb(createReadStream(caminho)) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(tamanho),
      "Content-Disposition": disposicao,
      "Cache-Control": "private, no-store",
    },
  });
}
