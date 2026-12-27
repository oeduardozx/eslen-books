import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import LeitorEpub from "./LeitorEpub";
import LeitorPdf from "./LeitorPdf";

export default async function LerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ p?: string }>;
}) {
  const { id } = await params;
  const { p } = await searchParams;
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) notFound();

  const comum = {
    id: livro.id,
    titulo: livro.title,
    autor: livro.author,
    posicaoSalva: livro.location,
    // Para o dicionário buscar na língua do livro.
    lingua: livro.language,
  };

  // "?p=24": link de página vindo de um artigo de estudo.
  const citada = Number(p);
  const paginaCitada =
    Number.isInteger(citada) && citada >= 1
      ? Math.min(citada, livro.totalPages ?? citada)
      : null;

  return livro.format === "EPUB" ? (
    <LeitorEpub {...comum} pdfDeOrigem={livro.fluidoDe} />
  ) : (
    <LeitorPdf {...comum} paginaCitada={paginaCitada} />
  );
}
