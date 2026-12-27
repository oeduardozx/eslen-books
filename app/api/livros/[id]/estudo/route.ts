import { NextResponse } from "next/server";
import { z } from "zod";
import {
  iniciarGeracao,
  marcarInterrompidas,
  MAX_PAGINAS_FOTO,
  SemTexto,
} from "@/lib/estudo";
import { resumoDoArtigo } from "@/lib/artigos";
import { resumoDosCartoes } from "@/lib/flashcards-banco";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

/// Tudo de estudo do livro, para a tela acompanhar as gerações em andamento.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await marcarInterrompidas(id);
  const [tarefas, artigos, mapas, questionarios, flashcards] = await Promise.all([
    prisma.tarefaEstudo.findMany({
      where: { bookId: id },
      orderBy: { criadaEm: "desc" },
      take: 10,
    }),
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
  return NextResponse.json({
    tarefas,
    artigos: artigos.map(({ conteudo, ...a }) => ({ ...a, ...resumoDoArtigo(conteudo) })),
    mapas,
    questionarios: questionarios.map(({ perguntas, ...q }) => ({
      ...q,
      total: (JSON.parse(perguntas) as unknown[]).length,
    })),
    flashcards,
  });
}

const fonteSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("livro") }),
  z.object({ tipo: z.literal("capitulo"), indice: z.number().int().min(0) }),
  z.object({
    tipo: z.literal("paginas"),
    de: z.number().int().min(1),
    ate: z.number().int().min(1),
  }),
  z.object({ tipo: z.literal("grifos") }),
]);

const schema = z.object({
  tipo: z.enum(["mapa", "perguntas", "artigo", "flashcards"]),
  fonte: fonteSchema,
  foco: z.string().trim().max(300).nullish(),
  /// Páginas escaneadas, fotografadas pela tela (JPEG em base64).
  imagens: z
    .array(
      z.object({
        dados: z.string().min(100).max(4_000_000).regex(/^[A-Za-z0-9+/=]+$/),
        tipo: z.enum(["image/jpeg", "image/png"]),
      }),
    )
    .max(MAX_PAGINAS_FOTO)
    .optional(),
});

/// Pede uma geração. Responde na hora com a tarefa; o resultado aparece
/// quando ela termina (a tela consulta o GET acima).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const { id } = await params;
  const { tipo, fonte, foco, imagens } = dados.data;

  try {
    const tarefa = await iniciarGeracao(id, tipo, fonte, { imagens, foco });
    return NextResponse.json(tarefa, { status: 201 });
  } catch (e) {
    if (e instanceof SemTexto) {
      return NextResponse.json(
        {
          erro:
            e.paginas.length > MAX_PAGINAS_FOTO
              ? `Essa parte é escaneada (sem texto). Escolha até ${MAX_PAGINAS_FOTO} páginas por vez, que eu mando como foto.`
              : e.message,
          semTexto: true,
          paginas: e.paginas,
        },
        { status: 422 },
      );
    }
    return NextResponse.json(
      { erro: e instanceof Error ? e.message : "Não deu para começar." },
      { status: 400 },
    );
  }
}
