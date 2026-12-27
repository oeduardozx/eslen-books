import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { DOMParser } from "@xmldom/xmldom";
import { recursosPdfServidor } from "./pdf-recursos-servidor";
import { prisma } from "./prisma";
import { capitulosPeloTexto, textoLegivel } from "./legibilidade";
import { resolveStoredFile } from "./storage";

/// O texto de um livro, lido no servidor, para a IA de estudo trabalhar em
/// cima dele: o livro inteiro, um capítulo, um intervalo de páginas (PDF) ou
/// só os grifos e notas da pessoa.

export type Fonte =
  | { tipo: "livro" }
  | { tipo: "capitulo"; indice: number }
  | { tipo: "paginas"; de: number; ate: number }
  | { tipo: "grifos" };

/// Capítulo pelo sumário do livro. No PDF, `inicio`/`fim` são páginas; no
/// EPUB, posições na ordem de leitura (spine).
export type Capitulo = { titulo: string; inicio: number; fim: number };

type Lido = {
  /// Texto de cada página (PDF) ou de cada arquivo da ordem de leitura (EPUB).
  /// Página de PDF sem texto legível — escaneada, ou de fonte embaralhada —
  /// vem vazia, a não ser que o OCR já a tenha lido.
  partes: string[];
  capitulos: Capitulo[];
  pdf: boolean;
};

/// Livro já lido, por arquivo, data de modificação e OCR: extrair um PDF de
/// 200 páginas leva alguns segundos, e a mesma sessão de estudo pede várias
/// vezes. Página nova do OCR muda a chave e o livro é relido.
const cache = new Map<string, { chave: string; lido: Lido }>();

async function lerLivro(bookId: string, filePath: string, formato: string): Promise<Lido> {
  const caminho = resolveStoredFile(filePath);
  const { mtimeMs } = await stat(caminho);
  const ocr =
    formato === "PDF"
      ? await prisma.paginaOcr.findMany({
          where: { bookId },
          select: { pagina: true, texto: true, criadaEm: true },
        })
      : [];
  const ultimaDoOcr = Math.max(0, ...ocr.map((p) => p.criadaEm.getTime()));
  const chave = `${mtimeMs}:${ocr.length}:${ultimaDoOcr}`;
  const guardado = cache.get(caminho);
  if (guardado && guardado.chave === chave) return guardado.lido;

  const dados = await readFile(caminho);
  const lido =
    formato === "PDF"
      ? await lerPdf(dados, new Map(ocr.map((p) => [p.pagina, p.texto])))
      : await lerEpub(dados);
  cache.set(caminho, { chave, lido });
  return lido;
}

/// Quanto do PDF não tem texto legível, nem pelo OCR. Acima de um terço, o
/// estudo e o leitor oferecem o reconhecimento de texto.
export async function paginasIlegiveis(bookId: string) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { filePath: true, format: true },
  });
  if (!livro || livro.format !== "PDF") return { ilegiveis: 0, total: 0 };
  try {
    const { partes } = await lerLivro(bookId, livro.filePath, livro.format);
    return { ilegiveis: partes.filter((p) => !p).length, total: partes.length };
  } catch {
    return { ilegiveis: 0, total: 0 };
  }
}

async function lerPdf(dados: Buffer, ocr: Map<number, string>): Promise<Lido> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarefa = pdfjs.getDocument({
    data: new Uint8Array(dados),
    ...recursosPdfServidor(),
    disableFontFace: true,
    useSystemFonts: false,
  });
  const doc = await tarefa.promise;

  const partes: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const lidoPeloOcr = ocr.get(n);
    if (lidoPeloOcr !== undefined) {
      partes.push(lidoPeloOcr);
      continue;
    }
    const conteudo = await (await doc.getPage(n)).getTextContent();
    const texto = conteudo.items
      .map((i) =>
        "str" in i ? i.str + ((i as { hasEOL?: boolean }).hasEOL ? "\n" : "") : "",
      )
      .join("")
      .replace(/[ \t]+/g, " ")
      .trim();
    // Texto embaralhado conta como página sem texto: mandar "|$#%" para a IA
    // só faz ela inventar.
    partes.push(textoLegivel(texto) ? texto : "");
  }

  // Capítulos: o primeiro nível do sumário, cada um indo até o seguinte.
  const capitulos: Capitulo[] = [];
  const sumario = (await doc.getOutline()) as { title: string; dest: unknown }[] | null;
  for (const item of sumario ?? []) {
    try {
      const destino =
        typeof item.dest === "string" ? await doc.getDestination(item.dest) : item.dest;
      if (Array.isArray(destino) && destino[0]) {
        const pagina = (await doc.getPageIndex(destino[0])) + 1;
        capitulos.push({ titulo: item.title.trim(), inicio: pagina, fim: doc.numPages });
      }
    } catch {
      // destino quebrado: o capítulo fica de fora
    }
  }
  capitulos.sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i < capitulos.length - 1; i++) {
    capitulos[i].fim = Math.max(capitulos[i].inicio, capitulos[i + 1].inicio - 1);
  }

  await tarefa.destroy();
  // Sem sumário: procura os títulos ("Capítulo 3", "IV") no próprio texto.
  return {
    partes,
    capitulos: capitulos.length ? capitulos : capitulosPeloTexto(partes),
    pdf: true,
  };
}

/// XHTML para texto corrido, mantendo quebras de parágrafo.
function textoDoXhtml(xhtml: string) {
  return xhtml
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|tr)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

async function lerEpub(dados: Buffer): Promise<Lido> {
  const zip = await JSZip.loadAsync(dados);
  const parser = new DOMParser();

  const container = await zip.file("META-INF/container.xml")?.async("string");
  const caminhoOpf = container
    ? parser
        .parseFromString(container, "application/xml")
        .getElementsByTagName("rootfile")[0]
        ?.getAttribute("full-path")
    : null;
  const opf = caminhoOpf ? await zip.file(caminhoOpf)?.async("string") : null;
  if (!caminhoOpf || !opf) return { partes: [], capitulos: [], pdf: false };

  const base = path.posix.dirname(caminhoOpf);
  const resolver = (href: string) =>
    path.posix.normalize(base === "." ? href : `${base}/${href}`).split("#")[0];

  const doc = parser.parseFromString(opf, "application/xml");
  const manifesto = new Map<string, { href: string; tipo: string; props: string }>();
  const itens = doc.getElementsByTagName("item");
  for (let i = 0; i < itens.length; i++) {
    const it = itens[i];
    manifesto.set(it.getAttribute("id") ?? "", {
      href: it.getAttribute("href") ?? "",
      tipo: it.getAttribute("media-type") ?? "",
      props: it.getAttribute("properties") ?? "",
    });
  }

  // Ordem de leitura.
  const ordem: string[] = [];
  const refs = doc.getElementsByTagName("itemref");
  for (let i = 0; i < refs.length; i++) {
    const item = manifesto.get(refs[i].getAttribute("idref") ?? "");
    if (item) ordem.push(resolver(item.href));
  }

  const partes: string[] = [];
  for (const arquivo of ordem) {
    const xhtml = await zip.file(arquivo)?.async("string");
    partes.push(xhtml ? textoDoXhtml(xhtml) : "");
  }

  // Títulos dos capítulos: do sumário (EPUB 3 nav ou EPUB 2 NCX).
  const titulos = new Map<string, string>();
  const nav = [...manifesto.values()].find((m) => m.props.includes("nav"));
  const ncx = [...manifesto.values()].find((m) => m.tipo === "application/x-dtbncx+xml");
  if (nav) {
    const html = await zip.file(resolver(nav.href))?.async("string");
    const pasta = path.posix.dirname(resolver(nav.href));
    for (const m of html?.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi) ?? []) {
      const alvo = path.posix.normalize(`${pasta}/${m[1]}`).split("#")[0];
      if (!titulos.has(alvo)) titulos.set(alvo, textoDoXhtml(m[2]));
    }
  } else if (ncx) {
    const xml = await zip.file(resolver(ncx.href))?.async("string");
    const pasta = path.posix.dirname(resolver(ncx.href));
    for (const m of xml?.matchAll(
      /<navLabel>\s*<text>([\s\S]*?)<\/text>\s*<\/navLabel>\s*<content src="([^"]+)"/gi,
    ) ?? []) {
      const alvo = path.posix.normalize(`${pasta}/${m[2]}`).split("#")[0];
      if (!titulos.has(alvo)) titulos.set(alvo, textoDoXhtml(m[1]));
    }
  }

  const capitulos: Capitulo[] = [];
  ordem.forEach((arquivo, i) => {
    const titulo = titulos.get(arquivo);
    if (titulo) capitulos.push({ titulo, inicio: i, fim: ordem.length - 1 });
  });
  for (let i = 0; i < capitulos.length - 1; i++) {
    capitulos[i].fim = Math.max(capitulos[i].inicio, capitulos[i + 1].inicio - 1);
  }

  return { partes, capitulos, pdf: false };
}

export async function capitulosDoLivro(bookId: string) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { filePath: true, format: true },
  });
  if (!livro) return [];
  try {
    return (await lerLivro(bookId, livro.filePath, livro.format)).capitulos;
  } catch {
    return [];
  }
}

export type TextoDaFonte = {
  rotulo: string;
  texto: string;
  /// Páginas do intervalo sem texto que se consiga extrair — PDF escaneado.
  paginasSemTexto: number[];
};

/// Limite do texto mandado à IA (~300 mil palavras): o Sonnet aguenta, e
/// livro maior que isso é caso para capítulo.
const MAXIMO = 1_500_000;

export async function textoDaFonte(bookId: string, fonte: Fonte): Promise<TextoDaFonte> {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { filePath: true, format: true },
  });
  if (!livro) throw new Error("Livro não encontrado.");

  if (fonte.tipo === "grifos") {
    const grifos = await prisma.highlight.findMany({
      where: { bookId },
      orderBy: { createdAt: "asc" },
    });
    const texto = grifos
      .map((g) => {
        const onde = livro.format === "PDF" ? `[p. ${g.location}] ` : "";
        return `${onde}"${g.texto}"${g.note ? `\nNota minha: ${g.note}` : ""}`;
      })
      .join("\n\n");
    return { rotulo: "Meus grifos", texto, paginasSemTexto: [] };
  }

  const lido = await lerLivro(bookId, livro.filePath, livro.format);
  let de = 0;
  let ate = lido.partes.length - 1;
  let rotulo = "Livro inteiro";

  if (fonte.tipo === "capitulo") {
    const cap = lido.capitulos[fonte.indice];
    if (!cap) throw new Error("Capítulo não encontrado.");
    // No PDF o capítulo é em páginas (1 = primeira); no EPUB, posição (0 = primeira).
    de = lido.pdf ? cap.inicio - 1 : cap.inicio;
    ate = lido.pdf ? cap.fim - 1 : cap.fim;
    rotulo = cap.titulo;
  } else if (fonte.tipo === "paginas") {
    if (!lido.pdf) throw new Error("Intervalo de páginas é só para PDF.");
    de = Math.max(0, fonte.de - 1);
    ate = Math.min(lido.partes.length - 1, fonte.ate - 1);
    if (ate < de) throw new Error("Intervalo de páginas inválido.");
    rotulo = de === ate ? `Página ${de + 1}` : `Páginas ${de + 1}–${ate + 1}`;
  }

  const trechos: string[] = [];
  const paginasSemTexto: number[] = [];
  for (let i = de; i <= ate; i++) {
    const parte = lido.partes[i] ?? "";
    if (lido.pdf) {
      if (parte.replace(/\s/g, "").length < 40) paginasSemTexto.push(i + 1);
      trechos.push(`[p. ${i + 1}]\n${parte}`);
    } else {
      trechos.push(parte);
    }
  }

  return {
    rotulo,
    texto: trechos.join("\n\n").slice(0, MAXIMO),
    paginasSemTexto,
  };
}
