import { notFound } from "next/navigation";
import { marcarInterrompidos } from "@/lib/artigos-avulsos";
import { prisma } from "@/lib/prisma";
import { idDoVideo } from "@/lib/youtube";
import type { EstadoArtigo, Origem } from "../tipos";
import LeitorArtigo from "./LeitorArtigo";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ editar?: string }>;
};

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const artigo = await prisma.artigoAvulso.findUnique({
    where: { id },
    select: { titulo: true },
  });
  return { title: artigo?.titulo ?? "Artigo" };
}

/// Um artigo da aba Artigos aberto para ler — como no Kindle: a folha no
/// meio, a barra fina em cima com o quanto falta, o sumário ao lado. "Editar"
/// troca para o mesmo editor dos artigos de estudo.
export default async function ArtigoPage({ params, searchParams }: Params) {
  const { id } = await params;
  const { editar } = await searchParams;
  await marcarInterrompidos();

  const artigo = await prisma.artigoAvulso.findUnique({
    where: { id },
    include: { categoria: { select: { id: true, nome: true } } },
  });
  if (!artigo) notFound();

  const [titulos, proximo] = await Promise.all([
    prisma.artigoAvulso.findMany({
      orderBy: { atualizadoEm: "desc" },
      select: { id: true, titulo: true },
    }),
    // O próximo da pilha: o mais novo que ainda não foi lido.
    prisma.artigoAvulso.findFirst({
      where: { id: { not: id }, lidoEm: null, estado: "pronto" },
      orderBy: { criadoEm: "desc" },
      select: { id: true, titulo: true },
    }),
  ]);

  return (
    <LeitorArtigo
      key={`${artigo.id}-${artigo.estado}`}
      artigo={{
        id: artigo.id,
        titulo: artigo.titulo,
        resumo: artigo.resumo,
        conteudo: artigo.conteudo,
        origem: artigo.origem as Origem,
        videoId: artigo.fonteUrl ? idDoVideo(artigo.fonteUrl) : null,
        autor: artigo.autor,
        duracao: artigo.duracao,
        idiomaOriginal: artigo.idiomaOriginal,
        estado: artigo.estado as EstadoArtigo,
        erro: artigo.erro,
        progresso: artigo.progresso,
        lido: Boolean(artigo.lidoEm),
        categoria: artigo.categoria,
        temOriginal: Boolean(artigo.original),
        criadoEm: artigo.criadoEm.toLocaleDateString("pt-BR", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      }}
      titulos={titulos}
      proximo={proximo}
      editarInicial={editar === "1"}
    />
  );
}
