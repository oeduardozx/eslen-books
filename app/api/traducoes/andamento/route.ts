import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { marcarInterrompidas } from "@/lib/traducoes";

/// Como vão as traduções em andamento: `?ids=a,b`.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 50);

  await marcarInterrompidas();
  const traducoes = await prisma.traducao.findMany({
    where: { id: { in: ids } },
    select: { id: true, estado: true, erro: true, paginas: true, feitas: true },
  });
  return NextResponse.json(traducoes);
}
