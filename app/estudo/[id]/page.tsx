import { notFound } from "next/navigation";
import { resumoDoArtigo } from "@/lib/artigos";
import { marcarInterrompidas } from "@/lib/estudo";
import { prisma } from "@/lib/prisma";
import { situacaoOcr } from "@/lib/ocr";
import { capitulosDoLivro } from "@/lib/texto-do-livro";
import { resumoDosCartoes } from "@/lib/flashcards-banco";
import Estudo from "./Estudo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id }, select: { title: true } });
  return { title: livro ? `Estudo · ${livro.title}` : "Estudo" };
}

/// O estudo de um livro: a conversa com o professor e, recolhidos, artigos,
/// mapas mentais, perguntas e flashcards — cada livro com os seus, feitos em
/// cima do texto dele.
export default async function EstudoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string }>;
}) {
  const { id } = await params;
  const { aba } = await searchParams;
  const livro = await prisma.book.findUnique({
    where: { id },
    select: { id: true, title: true, author: true, format: true, totalPages: true },
  });
  if (!livro) notFound();

  await marcarInterrompidas(id);
  const ocr = livro.format === "PDF" ? await situacaoOcr(id) : null;
  const [capitulos, grifos, tarefas, artigos, mapas, questionarios, flashcards] = await Promise.all([
    capitulosDoLivro(id),
    prisma.highlight.count({ where: { bookId: id } }),
    prisma.tarefaEstudo.findMany({ where: { bookId: id }, orderBy: { criadaEm: "desc" }, take: 10 }),
    prisma.artigo.findMany({
      where: { bookId: id },
      orderBy: { atualizadoEm: "desc" },
      select: { id: true, titulo: true, conteudo: true, atualizadoEm: true },
    }),
    prisma.mapaMental.findMany({
      where: { bookId: id },
      orderBy: { criadoEm: "desc" },
      select: { id: true, titulo: true, fonte: true, criadoEm: true },
    }),
    prisma.questionario.findMany({
      where: { bookId: id },
      orderBy: { criadoEm: "desc" },
      select: { id: true, titulo: true, fonte: true, acertos: true, perguntas: true, criadoEm: true },
    }),
    resumoDosCartoes(id),
  ]);

  return (
    <Estudo
      livro={livro}
      capitulos={capitulos.map((c) => c.titulo)}
      ocr={ocr}
      temGrifos={grifos > 0}
      abaInicial={
        aba === "artigos" || aba === "mapas" || aba === "perguntas" || aba === "flashcards" ? aba : "professor"
      }
      inicial={{
        tarefas: tarefas.map((t) => ({ ...t, criadaEm: t.criadaEm.toISOString() })),
        artigos: artigos.map(({ conteudo, ...a }) => ({
          ...a,
          ...resumoDoArtigo(conteudo),
          atualizadoEm: a.atualizadoEm.toISOString(),
        })),
        mapas: mapas.map((m) => ({ ...m, criadoEm: m.criadoEm.toISOString() })),
        questionarios: questionarios.map(({ perguntas, ...q }) => ({
          ...q,
          criadoEm: q.criadoEm.toISOString(),
          total: (JSON.parse(perguntas) as unknown[]).length,
        })),
        flashcards,
      }}
    />
  );
}
