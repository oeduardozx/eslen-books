import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CAPAS_DIR, resolveStoredFile, STORAGE_DIR } from "@/lib/storage";

const TIPOS: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

/// Só o que faz sentido alguém escolher como capa. SVG fica de fora de
/// propósito: é um documento executável, e capa vem de arquivo do usuário.
const EXTENSAO_ENVIO: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const LIMITE = 8 * 1024 * 1024;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });

  if (!livro?.coverPath) {
    return NextResponse.json({ erro: "Sem capa." }, { status: 404 });
  }

  const caminho = resolveStoredFile(livro.coverPath);

  let bytes: Buffer;
  let marca: string;
  try {
    const info = await stat(caminho);
    marca = `"${info.size}-${info.mtimeMs}"`;
    bytes = await readFile(caminho);
  } catch {
    return NextResponse.json({ erro: "Capa não encontrada." }, { status: 404 });
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type":
        TIPOS[path.extname(livro.coverPath).toLowerCase()] ?? "image/jpeg",
      "Content-Length": String(bytes.length),
      // A capa pode ser trocada pela ficha do livro, então não dá para marcar
      // como imutável: o navegador ficaria com a antiga para sempre. O ETag
      // sai do tamanho e da data do arquivo — revalidar custa um 304.
      ETag: marca,
      "Cache-Control": "private, no-cache",
    },
  });
}

/// Grava a capa.
///
/// Sem `?substituir=1` ela só entra se ainda não houver capa — é assim que o
/// envio de PDF funciona, mandando o PNG gerado no navegador logo depois de
/// criar o livro, sem risco de atropelar uma capa que já veio do arquivo.
/// Com o parâmetro, troca mesmo, que é o caso da ficha do livro.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const substituir =
    new URL(request.url).searchParams.get("substituir") === "1";

  if (livro.coverPath && !substituir) {
    return NextResponse.json({ ok: true, jaTinha: true });
  }

  const tipo = (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  // O envio do leitor de PDF manda PNG cru sem declarar tipo; nesse caso o
  // padrão continua sendo PNG.
  const extensao = EXTENSAO_ENVIO[tipo] ?? (tipo === "" ? ".png" : null);
  if (!extensao) {
    return NextResponse.json(
      { erro: "Formato de imagem não aceito. Use JPG, PNG, WEBP ou GIF." },
      { status: 415 },
    );
  }

  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length === 0 || bytes.length > LIMITE) {
    return NextResponse.json(
      { erro: "Imagem vazia ou acima de 8 MB." },
      { status: 400 },
    );
  }

  const relativa = path.posix.join("capas", `${livro.id}${extensao}`);
  await mkdir(CAPAS_DIR, { recursive: true });
  await writeFile(path.join(STORAGE_DIR, relativa), bytes);

  // Trocar JPG por PNG muda o caminho: o arquivo velho tem de sair, senão
  // fica lixo na pasta para sempre.
  if (livro.coverPath && livro.coverPath !== relativa) {
    await unlink(resolveStoredFile(livro.coverPath)).catch(() => {});
  }

  await prisma.book.update({ where: { id }, data: { coverPath: relativa } });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  if (livro.coverPath) {
    await unlink(resolveStoredFile(livro.coverPath)).catch(() => {});
    await prisma.book.update({ where: { id }, data: { coverPath: null } });
  }

  // Sem capa o cartão volta a desenhar a capa gerada, então remover é seguro.
  return NextResponse.json({ ok: true });
}
