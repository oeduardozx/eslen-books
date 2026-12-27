import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveStoredFile } from "@/lib/storage";

const TIPOS: Record<string, string> = {
  EPUB: "application/epub+zip",
  PDF: "application/pdf",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });

  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const caminho = resolveStoredFile(livro.filePath);

  let tamanho: number;
  try {
    tamanho = (await stat(caminho)).size;
  } catch {
    return NextResponse.json(
      { erro: "Arquivo do livro não está mais no disco." },
      { status: 410 },
    );
  }

  const stream = Readable.toWeb(
    createReadStream(caminho),
  ) as ReadableStream<Uint8Array>;

  return new Response(stream, {
    headers: {
      "Content-Type": TIPOS[livro.format] ?? "application/octet-stream",
      "Content-Length": String(tamanho),
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
