import { NextResponse } from "next/server";
import { z } from "zod";
import { tirarDaFila } from "@/lib/artigos-avulsos";
import { registrarDiaDeArtigo } from "@/lib/estatisticas";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  titulo: z.string().trim().min(1).max(200).optional(),
  resumo: z.string().trim().max(400).nullable().optional(),
  conteudo: z.string().max(600_000).optional(),
  categoriaId: z.string().nullable().optional(),
  favorito: z.boolean().optional(),
  nota: z.number().int().min(1).max(10).nullable().optional(),
  /// Posição na grade, ao arrastar.
  ordem: z.number().finite().optional(),
  progresso: z.number().min(0).max(1).optional(),
  lido: z.boolean().optional(),
  /// Marca que foi aberto agora: a ficha da aba começa no último aberto.
  aberto: z.literal(true).optional(),
});

/// O texto colado ou a transcrição, do jeito que vieram.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const artigo = await prisma.artigoAvulso.findUnique({
    where: { id },
    select: { original: true },
  });
  if (!artigo) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  return NextResponse.json(artigo);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const { id } = await params;
  const { lido, aberto, resumo, ...resto } = dados.data;
  const atualizados = await prisma.artigoAvulso.updateMany({
    where: { id },
    data: {
      ...resto,
      ...(resumo !== undefined ? { resumo: resumo || null } : {}),
      ...(lido !== undefined ? { lidoEm: lido ? new Date() : null } : {}),
      ...(aberto ? { abertoEm: new Date() } : {}),
    },
  });
  if (atualizados.count === 0) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  // Progresso salvo pelo leitor, ou marcado como lido: hoje teve leitura.
  if ((resto.progresso ?? 0) > 0 || lido) await registrarDiaDeArtigo();
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  tirarDaFila(id);
  await prisma.artigoAvulso.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
