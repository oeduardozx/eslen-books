import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const apagados = await prisma.bookmark.deleteMany({ where: { id } });

  if (apagados.count === 0) {
    return NextResponse.json(
      { erro: "Marcador não encontrado." },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}
