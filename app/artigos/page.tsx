import Busca from "@/app/componentes/Busca";
import Topo from "@/app/componentes/Topo";
import { resumoDoArtigo } from "@/lib/artigos";
import { marcarInterrompidos } from "@/lib/artigos-avulsos";
import { prisma } from "@/lib/prisma";
import { haQuanto } from "@/lib/tempo";
import { idDoVideo } from "@/lib/youtube";
import MesaArtigos from "./MesaArtigos";
import NovoArtigo from "./NovoArtigo";
import type { ArtigoMesa, EstadoArtigo, Origem } from "./tipos";

export const metadata = { title: "Artigos" };
export const dynamic = "force-dynamic";

/// A aba Artigos: o que você lê fora dos livros — textos colados e vídeos do
/// YouTube que a IA transforma em artigo, e o que você mesmo escreve.
export default async function ArtigosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  await marcarInterrompidos();

  const [artigos, total, ordemDeChegada, categorias] = await Promise.all([
    prisma.artigoAvulso.findMany({
      where: q
        ? {
            OR: [
              { titulo: { contains: q } },
              { resumo: { contains: q } },
              { autor: { contains: q } },
              { conteudo: { contains: q } },
            ],
          }
        : undefined,
      // A ordem que a pessoa monta arrastando; o novo entra no topo.
      orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }],
      select: {
        id: true,
        titulo: true,
        ordem: true,
        resumo: true,
        conteudo: true,
        origem: true,
        fonteUrl: true,
        autor: true,
        duracao: true,
        idiomaOriginal: true,
        estado: true,
        erro: true,
        progresso: true,
        lidoEm: true,
        abertoEm: true,
        favorito: true,
        nota: true,
        categoriaId: true,
        criadoEm: true,
      },
    }),
    prisma.artigoAvulso.count(),
    prisma.artigoAvulso.findMany({
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      select: { id: true },
    }),
    prisma.categoriaArtigo.findMany({
      orderBy: [{ ordem: "asc" }, { criadaEm: "asc" }],
      select: { id: true, nome: true, ordem: true },
    }),
  ]);

  const numeros = new Map(ordemDeChegada.map((a, i) => [a.id, i + 1]));
  const agora = new Date();

  // A ficha abre no último artigo aberto — o "continuar lendo" já na tela.
  const ultimoAberto = artigos.reduce<(typeof artigos)[number] | null>(
    (melhor, a) =>
      a.abertoEm && (!melhor?.abertoEm || a.abertoEm > melhor.abertoEm) ? a : melhor,
    null,
  );

  const lista: ArtigoMesa[] = artigos.map((a) => {
    const { trecho, palavras } = resumoDoArtigo(a.conteudo);
    const grifo = a.conteudo.match(/==([^=\n]{12,280})==/)?.[1]?.trim() ?? null;
    return {
      id: a.id,
      titulo: a.titulo,
      resumo: a.resumo,
      trecho,
      grifo,
      palavras,
      origem: a.origem as Origem,
      videoId: a.fonteUrl ? idDoVideo(a.fonteUrl) : null,
      autor: a.autor,
      duracao: a.duracao,
      idiomaOriginal: a.idiomaOriginal,
      estado: a.estado as EstadoArtigo,
      erro: a.erro,
      progresso: a.progresso,
      lido: Boolean(a.lidoEm),
      favorito: a.favorito,
      nota: a.nota,
      ordem: a.ordem,
      categoriaId: a.categoriaId,
      quando: haQuanto(a.criadoEm, agora) ?? "",
      numero: numeros.get(a.id) ?? 0,
    };
  });

  return (
    <div className="min-h-dvh">
      <Topo
        ativo="artigos"
        acoes={
          <>
            {total > 0 && <Busca placeholder="Procurar um artigo…" rotulo="Buscar nos artigos" />}
            <NovoArtigo categorias={categorias} />
          </>
        }
      />

      {total === 0 ? (
        <main className="margem min-h-[calc(100dvh-4rem)] pt-5 pr-4 pb-24 pl-9 sm:py-6 sm:pr-8 sm:pl-12">
          <div className="entrada mx-auto max-w-3xl py-14 text-center">
            <h1 className="t-mao text-[34px]">nenhum artigo ainda</h1>
            <p className="t-corpo mx-auto mt-4 max-w-md text-tinta-2">
              Cole um texto ou o link de um vídeo do YouTube e a IA transforma em artigo
              formatado — em português, mesmo se vier em inglês.
            </p>
            <NovoArtigo categorias={categorias} grande />
          </div>
        </main>
      ) : (
        <MesaArtigos
          artigos={lista}
          categorias={categorias}
          inicial={ultimoAberto?.id ?? null}
          buscando={Boolean(q)}
        />
      )}
    </div>
  );
}
