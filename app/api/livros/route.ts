import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { lerMetadadosEpub, type Metadados } from "@/lib/metadados";
import { prisma } from "@/lib/prisma";
import { CAPAS_DIR, STORAGE_DIR } from "@/lib/storage";

const TAMANHO_MAXIMO = 200 * 1024 * 1024; // 200 MB

const FORMATOS: Record<string, "EPUB" | "PDF"> = {
  ".epub": "EPUB",
  ".pdf": "PDF",
};

export async function POST(request: Request) {
  const form = await request.formData();
  const arquivo = form.get("arquivo");

  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return NextResponse.json({ erro: "Envie um arquivo." }, { status: 400 });
  }

  const extensao = path.extname(arquivo.name).toLowerCase();
  const formato = FORMATOS[extensao];
  if (!formato) {
    return NextResponse.json(
      { erro: "Formato não suportado. Use EPUB ou PDF." },
      { status: 415 },
    );
  }

  if (arquivo.size > TAMANHO_MAXIMO) {
    return NextResponse.json(
      { erro: "Arquivo maior que 200 MB." },
      { status: 413 },
    );
  }

  const dados = Buffer.from(await arquivo.arrayBuffer());

  // Um arquivo com metadados quebrados ainda deve entrar na estante.
  // PDF é analisado no navegador depois do envio (ver lib/metadados.ts).
  let meta: Metadados = {};
  if (formato === "EPUB") {
    try {
      meta = await lerMetadadosEpub(dados);
    } catch (e) {
      console.error("Falha ao ler metadados de", arquivo.name, e);
    }
  }

  const titulo = (form.get("titulo") as string | null)?.trim();
  const autor = (form.get("autor") as string | null)?.trim();

  // Livro novo entra no fim da "Minha ordem": a ordem que a pessoa montou
  // arrastando as capas não é bagunçada por quem chega.
  const ultimo = await prisma.book.aggregate({ _max: { ordem: true } });

  const livro = await prisma.book.create({
    data: {
      ordem: (ultimo._max.ordem ?? 0) + 1,
      // O que a pessoa digitou tem prioridade sobre o que veio do arquivo.
      title: titulo || meta.title || path.basename(arquivo.name, extensao),
      author: autor || meta.author || null,
      format: formato,
      language: meta.language ?? null,
      publisher: meta.publisher ?? null,
      isbn: meta.isbn ?? null,
      description: meta.description ?? null,
      publishedAt: meta.publishedAt ?? null,
      totalPages: meta.totalPages ?? null,
      // O nome no disco vem do id gerado, nunca do nome enviado.
      filePath: "",
      fileSize: arquivo.size,
    },
  });

  const relativo = `${livro.id}${extensao}`;

  try {
    await mkdir(STORAGE_DIR, { recursive: true });
    await writeFile(path.join(STORAGE_DIR, relativo), dados);
  } catch (e) {
    // Sem arquivo em disco o registro seria um fantasma na estante.
    await prisma.book.delete({ where: { id: livro.id } }).catch(() => {});
    throw e;
  }

  let capaRelativa: string | null = null;
  if (meta.capa) {
    try {
      capaRelativa = path.posix.join("capas", `${livro.id}${meta.capa.extensao}`);
      await mkdir(CAPAS_DIR, { recursive: true });
      await writeFile(path.join(STORAGE_DIR, capaRelativa), meta.capa.bytes);
    } catch (e) {
      // Livro sem capa continua utilizável.
      console.error("Falha ao gravar capa de", arquivo.name, e);
      capaRelativa = null;
    }
  }

  const atualizado = await prisma.book.update({
    where: { id: livro.id },
    data: { filePath: relativo, coverPath: capaRelativa },
  });

  return NextResponse.json(
    { id: atualizado.id, title: atualizado.title, format: atualizado.format },
    { status: 201 },
  );
}
