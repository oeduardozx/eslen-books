import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import EditorArtigo from "./EditorArtigo";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; artigoId: string }> };

export async function generateMetadata({ params }: Params) {
  const { artigoId } = await params;
  const artigo = await prisma.artigo.findUnique({
    where: { id: artigoId },
    select: { titulo: true },
  });
  return { title: artigo ? artigo.titulo : "Artigo" };
}

/// Um artigo de estudo aberto na página inteira, como nota no Obsidian: os
/// outros artigos do livro à esquerda, sumário e grifos à direita.
export default async function ArtigoPage({ params }: Params) {
  const { id, artigoId } = await params;
  const [livro, artigo] = await Promise.all([
    prisma.book.findUnique({
      where: { id },
      select: { id: true, title: true, author: true, format: true },
    }),
    prisma.artigo.findUnique({ where: { id: artigoId } }),
  ]);
  if (!livro || !artigo || artigo.bookId !== livro.id) notFound();

  const [artigos, grifos] = await Promise.all([
    prisma.artigo.findMany({
      where: { bookId: id },
      orderBy: { atualizadoEm: "desc" },
      select: { id: true, titulo: true, atualizadoEm: true },
    }),
    prisma.highlight.findMany({
      where: { bookId: id },
      orderBy: { createdAt: "asc" },
      select: { id: true, texto: true, note: true, color: true, location: true },
    }),
  ]);

  // No PDF o lugar do grifo é o número da página: dá para ordenar e citar.
  const pdf = livro.format === "PDF";
  const lista = grifos
    .map((g) => ({
      id: g.id,
      texto: g.texto,
      nota: g.note,
      cor: g.color,
      pagina: pdf && Number.isFinite(Number(g.location)) ? Number(g.location) : null,
    }))
    .sort((a, b) => (a.pagina ?? 0) - (b.pagina ?? 0));

  return (
    <EditorArtigo
      key={artigo.id}
      livro={livro}
      artigo={{
        id: artigo.id,
        titulo: artigo.titulo,
        conteudo: artigo.conteudo,
        atualizadoEm: artigo.atualizadoEm.toISOString(),
      }}
      artigos={artigos.map((a) => ({ ...a, atualizadoEm: a.atualizadoEm.toISOString() }))}
      grifos={lista}
    />
  );
}
