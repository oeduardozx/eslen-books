import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const mapa = await prisma.mapaMental.findUnique({ where: { id } });
  if (!mapa) {
    return NextResponse.json({ erro: "Mapa não encontrado." }, { status: 404 });
  }
  return NextResponse.json(mapa);
}

const schema = z.object({ titulo: z.string().trim().min(1).max(200) });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Título inválido." }, { status: 400 });
  }
  const { id } = await params;
  await prisma.mapaMental.updateMany({ where: { id }, data: dados.data });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.mapaMental.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
