import { NextResponse } from "next/server";
import { estadoOcr, iniciarOcr, situacaoOcr } from "@/lib/ocr";
import { prisma } from "@/lib/prisma";
import { capitulosDoLivro } from "@/lib/texto-do-livro";

/// Reconhecimento de texto (OCR) de um PDF.
///
/// GET: em que pé está, e se o livro precisa dele — mais de um terço das
/// páginas sem texto legível. Com `?conteudo=1`, vem também o texto de cada
/// página lida pelo OCR (com a posição das palavras, para a camada de
/// seleção) e os capítulos achados no texto.
/// POST: começa, ou continua de onde parou.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const situacao = await situacaoOcr(id);
  if (!new URL(request.url).searchParams.has("conteudo")) {
    return NextResponse.json(situacao);
  }

  const [paginas, capitulos] = await Promise.all([
    prisma.paginaOcr.findMany({
      where: { bookId: id, NOT: { linhas: "[]" } },
      select: { pagina: true, texto: true, linhas: true },
      orderBy: { pagina: "asc" },
    }),
    capitulosDoLivro(id),
  ]);
  return NextResponse.json({
    ...situacao,
    capitulos,
    paginas: paginas.map((p) => ({ ...p, linhas: JSON.parse(p.linhas) })),
  });
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id }, select: { format: true } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }
  if (livro.format !== "PDF") {
    return NextResponse.json({ erro: "OCR é só para PDF." }, { status: 400 });
  }
  iniciarOcr(id);
  return NextResponse.json(await estadoOcr(id), { status: 202 });
}
