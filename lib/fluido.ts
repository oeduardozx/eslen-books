import { copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { aplicarCorrecoes, corrigirLivro, lerCorrecoes } from "./fluido-corrigir";
import { converterPdf } from "./fluido-ler";
import { textoLegivel } from "./legibilidade";
import { estadoOcr, iniciarOcr, situacaoOcr, type LinhaOcr } from "./ocr";
import { prisma } from "./prisma";
import { resolveStoredFile, STORAGE_DIR } from "./storage";

/// O e-book de um PDF: o texto do livro refeito em parágrafos, títulos e
/// capítulos (lib/fluido-montar.ts), gravado como EPUB e posto na estante ao
/// lado do PDF. Abre no leitor de texto, onde letra, tamanho, entrelinha,
/// margem e fundo são da pessoa — como num livro comprado para o Kindle.
///
/// Roda no servidor, um livro por vez, como o OCR. PDF escaneado passa pelo
/// OCR antes (o e-book precisa do texto). Refazer grava por cima do e-book
/// que já existe, sem criar outro. Com `corrigir`, a IA revisa o português
/// antes (lib/fluido-corrigir.ts); as correções guardadas valem também nos
/// refazer seguintes.

export type EstadoFluido = {
  rodando: boolean;
  /// "ocr" lendo as páginas escaneadas; "lendo" o PDF; "corrigindo" o
  /// português, com a IA (feitas e total são pedaços); "montando" o e-book.
  etapa: "ocr" | "lendo" | "corrigindo" | "montando" | null;
  feitas: number;
  total: number;
  erro: string | null;
  /// O e-book na estante, quando já existe.
  ebookId: string | null;
};

type Execucao = {
  etapa: "ocr" | "lendo" | "corrigindo" | "montando";
  feitas: number;
  total: number;
  erro: string | null;
};

// Sobrevive ao hot reload do `next dev`, como o OCR.
const global = globalThis as unknown as {
  execucoesFluido?: Map<string, Execucao>;
  filaFluido?: Promise<unknown>;
};
const execucoes = (global.execucoesFluido ??= new Map());

export async function estadoFluido(pdfId: string): Promise<EstadoFluido> {
  const ebook = await prisma.book.findFirst({
    where: { fluidoDe: pdfId },
    select: { id: true },
    orderBy: { addedAt: "desc" },
  });
  const exec = execucoes.get(pdfId);
  return {
    rodando: Boolean(exec && !exec.erro),
    etapa: exec && !exec.erro ? exec.etapa : null,
    feitas: exec?.feitas ?? 0,
    total: exec?.total ?? 0,
    erro: exec?.erro ?? null,
    ebookId: ebook?.id ?? null,
  };
}

/// Põe o PDF na fila. Se já está nela, não faz nada.
export function iniciarFluido(pdfId: string, corrigir = false) {
  const atual = execucoes.get(pdfId);
  if (atual && !atual.erro) return;

  execucoes.set(pdfId, { etapa: "lendo", feitas: 0, total: 0, erro: null });
  global.filaFluido = (global.filaFluido ?? Promise.resolve()).then(() =>
    executar(pdfId, corrigir).then(
      () => execucoes.delete(pdfId),
      (e) => {
        console.error("E-book falhou", pdfId, e);
        const exec = execucoes.get(pdfId);
        if (exec) {
          exec.erro = /Invalid PDF|PDF header/i.test(String(e))
            ? "Não consegui abrir esse PDF. Ele está inteiro?"
            : e instanceof ErroDoFluido
              ? e.message
              : "Parou no meio. Tenta de novo?";
        }
      },
    ),
  );
}

class ErroDoFluido extends Error {}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function executar(pdfId: string, corrigir: boolean) {
  const livro = await prisma.book.findUnique({ where: { id: pdfId } });
  if (!livro || livro.format !== "PDF") return;
  const exec = execucoes.get(pdfId)!;

  // PDF escaneado: primeiro o OCR, que lê as páginas sem texto. Ele roda na
  // fila dele; aqui só acompanha.
  const ocr = await situacaoOcr(pdfId);
  if (ocr.precisa && ocr.feitas < ocr.total) {
    exec.etapa = "ocr";
    iniciarOcr(pdfId);
    for (;;) {
      const estado = await estadoOcr(pdfId);
      exec.feitas = estado.feitas;
      exec.total = estado.total;
      if (estado.erro) throw new ErroDoFluido("O reconhecimento do texto parou no meio. Tenta de novo?");
      if (!estado.rodando) break;
      await esperar(1500);
    }
  }

  exec.etapa = "lendo";
  exec.feitas = 0;
  const linhasOcr = await prisma.paginaOcr.findMany({
    where: { bookId: pdfId, NOT: { linhas: "[]" } },
    select: { pagina: true, linhas: true },
  });
  const capa = livro.coverPath
    ? {
        dados: await readFile(resolveStoredFile(livro.coverPath)).catch(() => null),
        tipo: /\.png$/i.test(livro.coverPath) ? ("image/png" as const) : ("image/jpeg" as const),
      }
    : null;

  const existente = await prisma.book.findFirst({ where: { fluidoDe: pdfId } });
  let erroDaCorrecao: string | null = null;
  const conversao = await converterPdf(new Uint8Array(await readFile(resolveStoredFile(livro.filePath))), {
    id: existente?.id ?? pdfId,
    titulo: livro.title,
    autor: livro.author,
    lingua: livro.language,
    capa: capa?.dados ? { dados: capa.dados, tipo: capa.tipo } : null,
    ocr: new Map(linhasOcr.map((p) => [p.pagina, JSON.parse(p.linhas) as LinhaOcr[]])),
    legivel: textoLegivel,
    aoAvancar: (feitas, total) => {
      exec.feitas = feitas;
      exec.total = total;
    },
    revisar: async (capitulos) => {
      if (corrigir) {
        exec.etapa = "corrigindo";
        await corrigirLivro(pdfId, capitulos, (feitas, total) => {
          exec.feitas = feitas;
          exec.total = total;
        }).catch((e) => {
          // O que já foi corrigido entra no e-book mesmo assim.
          erroDaCorrecao = `A correção parou no meio: ${e instanceof Error ? e.message : e}`;
        });
      }
      const correcoes = await lerCorrecoes(pdfId);
      if (correcoes) aplicarCorrecoes(capitulos, correcoes);
    },
  });
  exec.etapa = "montando";

  const temTexto = conversao.capitulos.some((c) => c.blocos.some((b) => "trechos" in b));
  if (!temTexto) {
    throw new ErroDoFluido("Não achei texto nesse PDF para montar o e-book.");
  }

  if (existente) {
    // Refazer: o arquivo novo vai por cima, com a mesma estrutura — a
    // posição salva e os grifos continuam valendo. Se não acharem mais o
    // lugar, o leitor abre no começo.
    await writeFile(resolveStoredFile(existente.filePath), conversao.epub);
    await prisma.book.update({
      where: { id: existente.id },
      data: { fileSize: conversao.epub.length },
    });
    if (erroDaCorrecao) throw new ErroDoFluido(erroDaCorrecao);
    return;
  }

  // Entra logo depois do PDF na "Minha ordem", na mesma categoria.
  const depois = await prisma.book.findFirst({
    where: { ordem: { gt: livro.ordem } },
    orderBy: { ordem: "asc" },
    select: { ordem: true },
  });
  const ebook = await prisma.book.create({
    data: {
      title: livro.title,
      author: livro.author,
      format: "EPUB",
      filePath: "",
      fileSize: conversao.epub.length,
      language: livro.language,
      publisher: livro.publisher,
      isbn: livro.isbn,
      description: livro.description,
      publishedAt: livro.publishedAt,
      categoriaId: livro.categoriaId,
      ordem: depois ? (livro.ordem + depois.ordem) / 2 : livro.ordem + 1,
      fluidoDe: pdfId,
    },
  });

  const relativo = `${ebook.id}.epub`;
  try {
    await writeFile(path.join(STORAGE_DIR, relativo), conversao.epub);
  } catch (e) {
    // Sem arquivo em disco o registro seria um fantasma na estante.
    await prisma.book.delete({ where: { id: ebook.id } }).catch(() => {});
    throw e;
  }

  let capaRelativa: string | null = null;
  if (livro.coverPath) {
    capaRelativa = path.posix.join("capas", `${ebook.id}${path.extname(livro.coverPath)}`);
    await copyFile(resolveStoredFile(livro.coverPath), path.join(STORAGE_DIR, capaRelativa)).catch(() => {
      capaRelativa = null;
    });
  }

  await prisma.book.update({
    where: { id: ebook.id },
    data: { filePath: relativo, coverPath: capaRelativa },
  });
  if (erroDaCorrecao) throw new ErroDoFluido(erroDaCorrecao);
}
