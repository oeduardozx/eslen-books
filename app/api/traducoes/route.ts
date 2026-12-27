import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enfileirar, pastaDaTraducao } from "@/lib/traducoes";

const TAMANHO_MAXIMO = 100 * 1024 * 1024; // 100 MB

/// Recebe um PDF para traduzir. Ele entra na hora, "traduzindo", e vai para
/// a fila do trabalhador.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const arquivo = form?.get("arquivo");

  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return NextResponse.json({ erro: "Envie um PDF." }, { status: 400 });
  }
  if (path.extname(arquivo.name).toLowerCase() !== ".pdf") {
    return NextResponse.json({ erro: "Só dá pra traduzir PDF." }, { status: 415 });
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    return NextResponse.json({ erro: "PDF maior que 100 MB." }, { status: 413 });
  }

  const dados = Buffer.from(await arquivo.arrayBuffer());
  // Todo PDF começa com "%PDF-" (às vezes depois de um pouco de lixo).
  if (!dados.subarray(0, 1024).includes("%PDF-")) {
    return NextResponse.json({ erro: "Esse arquivo não parece um PDF." }, { status: 415 });
  }

  const traducao = await prisma.traducao.create({
    data: {
      nome: path.basename(arquivo.name, path.extname(arquivo.name)).slice(0, 200) || "documento",
      tamanho: arquivo.size,
    },
  });

  try {
    const pasta = pastaDaTraducao(traducao.id);
    await mkdir(pasta, { recursive: true });
    await writeFile(path.join(pasta, "original.pdf"), dados);
  } catch (e) {
    console.error("Falha ao gravar o PDF para traduzir", e);
    await prisma.traducao.delete({ where: { id: traducao.id } });
    return NextResponse.json({ erro: "Não consegui guardar o PDF." }, { status: 500 });
  }

  enfileirar(traducao.id);
  return NextResponse.json({ id: traducao.id }, { status: 201 });
}
