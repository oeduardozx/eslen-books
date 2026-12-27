import { NextResponse } from "next/server";
import { z } from "zod";
import { enfileirar, type EscolhaCategoria } from "@/lib/artigos-avulsos";
import { prisma } from "@/lib/prisma";
import { buscarVideo, ErroVideo, idDoVideo } from "@/lib/youtube";

const schema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("escrever"), categoria: z.string().nullable().optional() }),
  z.object({
    tipo: z.literal("texto"),
    texto: z.string().trim().min(40, "Cola um texto um pouco maior.").max(300_000),
    categoria: z.string().nullable().optional(),
  }),
  z.object({
    tipo: z.literal("youtube"),
    url: z.string().trim().min(5),
    categoria: z.string().nullable().optional(),
  }),
]);

/// "ia" deixa a IA escolher; um id, aquela categoria; nada, sem categoria.
async function escolha(categoria: string | null | undefined): Promise<EscolhaCategoria> {
  if (categoria === "ia") return { ia: true };
  if (!categoria) return { ia: false, id: null };
  const existe = await prisma.categoriaArtigo.findUnique({
    where: { id: categoria },
    select: { id: true },
  });
  return { ia: false, id: existe?.id ?? null };
}

/// Artigo novo entra no topo da grade, acima do que a pessoa arrumou.
async function ordemDoTopo() {
  const { _min } = await prisma.artigoAvulso.aggregate({ _min: { ordem: true } });
  return (_min.ordem ?? 1) - 1;
}

/// Artigo novo: em branco para escrever, ou pedido à IA a partir de um texto
/// colado ou de um vídeo do YouTube. O pedido volta na hora, com o artigo
/// "gerando"; a escrita segue na fila.
export async function POST(request: Request) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json(
      { erro: dados.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 },
    );
  }
  const pedido = dados.data;
  const categoria = await escolha(pedido.categoria);
  const categoriaId = categoria.ia ? null : categoria.id;
  const ordem = await ordemDoTopo();

  if (pedido.tipo === "escrever") {
    const artigo = await prisma.artigoAvulso.create({
      data: { titulo: "Sem título", origem: "escrito", categoriaId, ordem },
    });
    return NextResponse.json({ id: artigo.id }, { status: 201 });
  }

  if (pedido.tipo === "texto") {
    const primeiraLinha = pedido.texto.split("\n").find((l) => l.trim())?.trim() ?? "";
    const artigo = await prisma.artigoAvulso.create({
      data: {
        titulo: primeiraLinha.replace(/^#+\s*/, "").slice(0, 90) || "Texto colado",
        origem: "texto",
        original: pedido.texto,
        estado: "gerando",
        categoriaId,
        ordem,
      },
    });
    enfileirar(artigo.id, { tipo: "texto", texto: pedido.texto }, categoria);
    return NextResponse.json({ id: artigo.id }, { status: 201 });
  }

  const videoId = idDoVideo(pedido.url);
  if (!videoId) {
    return NextResponse.json(
      { erro: "Esse link não parece de um vídeo do YouTube." },
      { status: 400 },
    );
  }
  let video;
  try {
    video = await buscarVideo(videoId);
  } catch (e) {
    return NextResponse.json(
      { erro: e instanceof ErroVideo ? e.message : "Não consegui pegar a legenda do vídeo." },
      { status: 422 },
    );
  }

  const artigo = await prisma.artigoAvulso.create({
    data: {
      titulo: video.titulo.slice(0, 200),
      origem: "youtube",
      fonteUrl: `https://www.youtube.com/watch?v=${video.id}`,
      autor: video.canal,
      duracao: video.duracao,
      original: video.transcricao,
      estado: "gerando",
      categoriaId,
      ordem,
    },
  });
  enfileirar(
    artigo.id,
    {
      tipo: "youtube",
      videoId: video.id,
      titulo: video.titulo,
      canal: video.canal,
      duracao: video.duracao,
      descricao: video.descricao,
      transcricao: video.transcricao,
    },
    categoria,
  );
  return NextResponse.json({ id: artigo.id }, { status: 201 });
}
