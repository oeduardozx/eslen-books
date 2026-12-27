import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

/// A seção do topo da biblioteca, a dos livros sem categoria, não é uma
/// categoria de verdade — não sai do lugar nem pode ser apagada —, mas tem
/// nome, que a pessoa escolhe. Vazio volta para "sem categoria".
const schema = z.object({ nome: z.string().trim().max(60) });

export async function PATCH(request: Request) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Nome inválido." }, { status: 400 });
  }
  const nomeSemCategoria = dados.data.nome || null;
  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, nomeSemCategoria },
    update: { nomeSemCategoria },
  });
  return NextResponse.json({ nome: nomeSemCategoria });
}
