import { NextResponse } from "next/server";
import { enfileirar } from "@/lib/artigos-avulsos";
import { prisma } from "@/lib/prisma";
import { idDoVideo } from "@/lib/youtube";

/// Escreve de novo a partir do original guardado — depois de um erro, ou
/// para refazer um artigo que não ficou bom.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const artigo = await prisma.artigoAvulso.findUnique({ where: { id } });
  if (!artigo) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  if (artigo.estado === "gerando") return NextResponse.json({ ok: true });
  if (!artigo.original) {
    return NextResponse.json(
      { erro: "Esse artigo não tem original para refazer." },
      { status: 400 },
    );
  }

  const videoId = artigo.fonteUrl ? idDoVideo(artigo.fonteUrl) : null;
  await prisma.artigoAvulso.update({
    where: { id },
    data: { estado: "gerando", erro: null },
  });
  enfileirar(
    id,
    videoId
      ? {
          tipo: "youtube",
          videoId,
          titulo: artigo.titulo,
          canal: artigo.autor,
          duracao: artigo.duracao,
          descricao: "",
          transcricao: artigo.original,
        }
      : { tipo: "texto", texto: artigo.original },
    artigo.categoriaId ? { ia: false, id: artigo.categoriaId } : { ia: true },
  );
  return NextResponse.json({ ok: true });
}
