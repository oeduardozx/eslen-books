import { readFile } from "node:fs/promises";
import path from "node:path";
import { textoLegivel } from "./legibilidade";
import { recursosPdfServidor } from "./pdf-recursos-servidor";
import { prisma } from "./prisma";
import { resolveStoredFile } from "./storage";
import { paginasIlegiveis } from "./texto-do-livro";

/// OCR de PDF: para livro escaneado ou com a fonte embaralhada (o pdf.js
/// extrai "|$#%" no lugar das letras), cada página vira imagem e o
/// tesseract lê o texto e onde está cada palavra. Com isso o leitor monta a
/// camada de seleção, a busca acha, e o estudo tem texto para trabalhar.
///
/// Roda no servidor, em segundo plano, um livro por vez — a pessoa não
/// precisa ficar com o livro aberto. Cada página é gravada assim que fica
/// pronta, então parar no meio (servidor reiniciado) não perde nada: pedir
/// de novo continua de onde parou.

/// `[x, largura, "palavra"]`, em frações da página.
export type PalavraOcr = [number, number, string];
/// `[x, y, largura, altura, palavras]`, em frações da página.
export type LinhaOcr = [number, number, number, number, PalavraOcr[]];

export type EstadoOcr = {
  /// Páginas do livro.
  total: number;
  /// Páginas já resolvidas (lidas pelo OCR ou com texto bom de origem).
  feitas: number;
  rodando: boolean;
  erro: string | null;
};

/// 216 dpi: o tesseract lê letra de livro sem erro e cada página leva uns
/// 3 segundos. A 300 dpi quase não melhora e demora o dobro.
const ESCALA = 3;

type Execucao = { total: number; feitas: number; erro: string | null };

// Sobrevive ao hot reload do `next dev`, como o cliente do Prisma.
const global = globalThis as unknown as {
  execucoesOcr?: Map<string, Execucao>;
  filaOcr?: Promise<unknown>;
};
const execucoes = (global.execucoesOcr ??= new Map());

export async function estadoOcr(bookId: string): Promise<EstadoOcr> {
  const rodando = execucoes.get(bookId);
  if (rodando) return { ...rodando, rodando: !rodando.erro };

  const [livro, feitas] = await Promise.all([
    prisma.book.findUnique({ where: { id: bookId }, select: { totalPages: true } }),
    prisma.paginaOcr.count({ where: { bookId } }),
  ]);
  return { total: livro?.totalPages ?? 0, feitas, rodando: false, erro: null };
}

/// O estado do OCR e se o livro precisa dele: mais de um terço das páginas
/// sem texto legível. Rodando, é só o progresso — medir as páginas relê o
/// PDF, e cada página nova do OCR invalidaria essa leitura.
export async function situacaoOcr(bookId: string) {
  const estado = await estadoOcr(bookId);
  if (estado.rodando) return { ...estado, precisa: true };
  const { ilegiveis, total } = await paginasIlegiveis(bookId);
  return { ...estado, precisa: total > 0 && ilegiveis > total / 3 };
}

/// Põe o livro na fila do OCR. Se já está na fila, não faz nada.
export function iniciarOcr(bookId: string) {
  const atual = execucoes.get(bookId);
  if (atual && !atual.erro) return;

  execucoes.set(bookId, { total: 0, feitas: 0, erro: null });
  global.filaOcr = (global.filaOcr ?? Promise.resolve()).then(() =>
    executar(bookId).then(
      () => execucoes.delete(bookId),
      (e) => {
        console.error("OCR falhou", bookId, e);
        const exec = execucoes.get(bookId);
        if (exec) exec.erro = "O reconhecimento parou no meio. Tente de novo.";
      },
    ),
  );
}

async function executar(bookId: string) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { filePath: true, format: true, language: true },
  });
  if (!livro || livro.format !== "PDF") return;

  const feitas = new Set(
    (
      await prisma.paginaOcr.findMany({ where: { bookId }, select: { pagina: true } })
    ).map((p) => p.pagina),
  );

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarefa = pdfjs.getDocument({
    data: new Uint8Array(await readFile(resolveStoredFile(livro.filePath))),
    ...recursosPdfServidor(),
  });
  const doc = await tarefa.promise;
  const exec = execucoes.get(bookId)!;
  exec.total = doc.numPages;
  exec.feitas = feitas.size;

  const { createWorker, PSM } = await import("tesseract.js");
  const lingua = /^(en|ingl)/i.test(livro.language ?? "") ? "eng" : "por";
  const opcoes = {
    langPath: path.join(process.cwd(), "node_modules", "@tesseract.js-data", lingua, "4.0.0"),
    gzip: true,
    // Sem cache em disco: senão ele grava o modelo na raiz do projeto.
    cacheMethod: "none",
  };
  const leitor = await createWorker(lingua, 1, opcoes);
  // Um segundo leitor, só para título de capítulo em numeral romano: sozinho
  // na linha, o "II" sai como "[E" e o "IX" como "XxX" na leitura normal.
  // Lendo uma linha só, e só com as letras I V X L C, acerta.
  const leitorDeTitulo = await createWorker(lingua, 1, opcoes);
  await leitorDeTitulo.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_LINE,
    tessedit_char_whitelist: "IVXLC",
  });

  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (feitas.has(n)) continue;
      const page = await doc.getPage(n);

      // Página com texto bom de origem não passa pelo OCR: o texto do PDF é
      // exato e a posição também. Fica registrada sem linhas, só para contar
      // como resolvida.
      const conteudo = await page.getTextContent();
      const original = conteudo.items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : ""))
        .join("");
      if (textoLegivel(original)) {
        await gravar(bookId, n, original.replace(/[ \t]+/g, " ").trim(), []);
      } else {
        const { texto, linhas } = await reconhecer(page, leitor, leitorDeTitulo, doc);
        await gravar(bookId, n, texto, linhas);
      }
      page.cleanup();
      exec.feitas++;
    }
  } finally {
    await leitor.terminate();
    await leitorDeTitulo.terminate();
    await tarefa.destroy();
  }
}

async function gravar(bookId: string, pagina: number, texto: string, linhas: LinhaOcr[]) {
  const dados = { texto, linhas: JSON.stringify(linhas) };
  await prisma.paginaOcr.upsert({
    where: { bookId_pagina: { bookId, pagina } },
    create: { bookId, pagina, ...dados },
    update: dados,
  });
}

type Pagina = Awaited<ReturnType<import("pdfjs-dist").PDFDocumentProxy["getPage"]>>;
type Leitor = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;
type Tela = HTMLCanvasElement & { toBuffer: (tipo: string) => Buffer };
type Documento = import("pdfjs-dist").PDFDocumentProxy & {
  canvasFactory: { create: (w: number, h: number) => { canvas: Tela } };
};
type Caixa = { x0: number; y0: number; x1: number; y1: number };

async function reconhecer(page: Pagina, leitor: Leitor, leitorDeTitulo: Leitor, doc: unknown) {
  const telas = (doc as Documento).canvasFactory;
  const vp = page.getViewport({ scale: ESCALA });
  const largura = Math.round(vp.width);
  const altura = Math.round(vp.height);
  // No Node, o pdf.js desenha no canvas do @napi-rs/canvas.
  const { canvas } = telas.create(largura, altura);
  await page.render({ canvas, viewport: vp }).promise;
  const imagem = canvas.toBuffer("image/png");

  const { data } = await leitor.recognize(imagem, {}, { text: false, blocks: true });

  const f = (v: number, total: number) => Math.round((v / total) * 10000) / 10000;
  const linhas: LinhaOcr[] = [];
  const paragrafos: string[] = [];

  for (const bloco of data.blocks ?? []) {
    for (const paragrafo of bloco.paragraphs) {
      const textoDoParagrafo: string[] = [];
      for (const linha of paragrafo.lines) {
        let palavras = linha.words
          .map((w) => ({ text: w.text.trim(), bbox: w.bbox as Caixa }))
          .filter((w) => w.text);
        if (palavras.length === 0) continue;

        // Linha curta sozinha no parágrafo pode ser título de capítulo em
        // numeral romano, que a leitura normal erra: relê só ela.
        const texto = palavras.map((w) => w.text).join(" ");
        if (
          paragrafo.lines.length === 1 &&
          texto.length <= 4 &&
          !/\d|^[—–-]/.test(texto)
        ) {
          const romano = await lerNumeralRomano(linha.bbox, canvas, telas, leitorDeTitulo);
          if (romano) palavras = [{ text: romano, bbox: linha.bbox }];
        }

        const { x0, y0, x1, y1 } = linha.bbox;
        linhas.push([
          f(x0, largura),
          f(y0, altura),
          f(x1 - x0, largura),
          f(y1 - y0, altura),
          palavras.map((w): PalavraOcr => [
            f(w.bbox.x0, largura),
            f(w.bbox.x1 - w.bbox.x0, largura),
            w.text,
          ]),
        ]);
        textoDoParagrafo.push(palavras.map((w) => w.text).join(" "));
      }
      if (textoDoParagrafo.length) paragrafos.push(textoDoParagrafo.join("\n"));
    }
  }

  return { texto: paragrafos.join("\n\n"), linhas };
}

/// Relê uma linha como numeral romano: recorta com folga, amplia e põe
/// margem branca — o tesseract erra letra solta colada na borda.
async function lerNumeralRomano(
  caixa: Caixa,
  pagina: Tela,
  telas: Documento["canvasFactory"],
  leitorDeTitulo: Leitor,
) {
  const alto = caixa.y1 - caixa.y0;
  const sx = caixa.x0 - alto * 0.3;
  const sy = caixa.y0 - alto * 0.3;
  const sl = caixa.x1 - caixa.x0 + alto * 0.6;
  const sa = alto * 1.6;
  const ampliar = 2;
  const borda = 40;

  const { canvas } = telas.create(
    Math.round(sl * ampliar + borda * 2),
    Math.round(sa * ampliar + borda * 2),
  );
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(pagina, sx, sy, sl, sa, borda, borda, sl * ampliar, sa * ampliar);

  const { data } = await leitorDeTitulo.recognize(canvas.toBuffer("image/png"));
  const lido = data.text.trim();
  return /^[IVXLC]{1,7}$/.test(lido) && data.confidence >= 60 ? lido : null;
}
