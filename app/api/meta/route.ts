import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  annualGoal: z.number().int().min(1).max(999),
});

export async function PUT(request: Request) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Meta inválida." }, { status: 400 });
  }

  const { annualGoal } = dados.data;
  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, annualGoal },
    update: { annualGoal },
  });

  return NextResponse.json({ ok: true });
}
