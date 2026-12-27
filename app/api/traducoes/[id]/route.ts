import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apagarArquivos } from "@/lib/traducoes";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.traducao.deleteMany({ where: { id } });
  await apagarArquivos(id);
  return NextResponse.json({ ok: true });
}
