import { unlink } from "node:fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { resolveStoredFile } from "@/lib/storage";

const opcional = (max: number) => z.string().trim().max(max).nullish();

const schema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  author: opcional(200),
  publisher: opcional(200),
  isbn: opcional(20),
  description: opcional(4000),
  publishedAt: opcional(40),
  language: opcional(20),
  totalPages: z.number().int().positive().max(100000).nullish(),
  // Posição corrigida à mão pela ficha do livro. Fica aqui, e não na rota de
  // progresso, porque ali cada gravação marca `lastReadAt` e conta um dia de
  // leitura — corrigir um número na ficha não é ter lido.
  location: z.string().trim().max(500).nullish(),
  percent: z.number().min(0).max(1).optional(),
  status: z.enum(["quero_ler", "lendo", "lido"]).optional(),
  favorite: z.boolean().optional(),
  rating: z.number().int().min(1).max(10).nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  /// Arrastar a capa: nova posição em "Minha ordem" e, se caiu em outra
  /// seção, a categoria nova (`null` = sem categoria).
  ordem: z.number().finite().optional(),
  categoriaId: z.string().min(1).max(40).nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json(
      { erro: dados.error.issues[0].message },
      { status: 400 },
    );
  }

  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const { tags, status, ...campos } = dados.data;

  if (
    campos.categoriaId &&
    !(await prisma.categoria.findUnique({ where: { id: campos.categoriaId } }))
  ) {
    return NextResponse.json({ erro: "Categoria não encontrada." }, { status: 404 });
  }

  await prisma.book.update({
    where: { id },
    data: {
      ...campos,
      ...(status ? { status } : {}),
      // Marcar como lido registra a data; desmarcar apaga.
      ...(status === "lido" && livro.status !== "lido"
        ? { finishedAt: new Date() }
        : {}),
      ...(status && status !== "lido" ? { finishedAt: null } : {}),
    },
  });

  if (tags) {
    await prisma.tagOnBook.deleteMany({ where: { bookId: id } });

    for (const nome of [...new Set(tags.map((t) => t.toLowerCase()))]) {
      const tag = await prisma.tag.upsert({
        where: { name: nome },
        create: { name: nome },
        update: {},
      });
      await prisma.tagOnBook.create({ data: { bookId: id, tagId: tag.id } });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  await prisma.book.delete({ where: { id } });

  // Registro já foi embora; sobrar arquivo órfão não quebra a biblioteca.
  await unlink(resolveStoredFile(livro.filePath)).catch(() => {});
  if (livro.coverPath) {
    await unlink(resolveStoredFile(livro.coverPath)).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
