import path from "node:path";
import { Lexer, type Token, type Tokens } from "marked";
import PDFDocument from "pdfkit";

/// Monta o PDF em português a partir do Markdown que a IA devolveu: A4,
/// texto corrido, títulos, listas, citações e tabelas. O layout do original
/// (colunas, figuras) não volta — o que volta é o texto, bem diagramado.
/// Roda no processo à parte que traduz (`scripts/traduzir-pdfs.mjs`).

/// A Liberation Sans que vem com o pdf.js: tem acento, travessão, aspas
/// curvas e o grego das fórmulas, e já está no node_modules.
const FONTES = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts");
const REGULAR = "regular";
const NEGRITO = "negrito";
const ITALICO = "italico";
const NEGRITO_ITALICO = "negrito-italico";

const TINTA = "#1f2430";
const TINTA_2 = "#5b6272";
const ACENTO = "#2d5bd1";
const FIO = "#d5dae4";

const CORPO = 10.5;
const ENTRELINHA = 3.2;
const TITULOS = [0, 19, 14, 12, 11, 10.5, 10.5];

type Doc = PDFKit.PDFDocument;
type Estilo = { negrito?: boolean; italico?: boolean; codigo?: boolean; link?: string };
type Trecho = Estilo & { texto: string };

const ENTIDADES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};
const decodificar = (s: string) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTIDADES[e]);

/// O Courier do PDF só conhece o Latin-1; código com outro caractere vai na
/// fonte do texto, para não virar quadradinho.
const cabeNoCourier = (s: string) => /^[\x20-\xff\n\t]*$/.test(s);

function fonteDo(t: Estilo) {
  if (t.codigo) return "Courier";
  if (t.negrito && t.italico) return NEGRITO_ITALICO;
  if (t.negrito) return NEGRITO;
  if (t.italico) return ITALICO;
  return REGULAR;
}

/// O texto de uma linha de Markdown em trechos com o mesmo estilo.
function trechos(tokens: Token[] | undefined, estilo: Estilo = {}): Trecho[] {
  const saida: Trecho[] = [];
  for (const t of tokens ?? []) {
    switch (t.type) {
      case "strong":
        saida.push(...trechos(t.tokens, { ...estilo, negrito: true }));
        break;
      case "em":
        saida.push(...trechos(t.tokens, { ...estilo, italico: true }));
        break;
      case "link":
        saida.push(...trechos(t.tokens, { ...estilo, link: t.href }));
        break;
      case "codespan": {
        const texto = decodificar(t.text);
        saida.push({ ...estilo, texto, codigo: cabeNoCourier(texto) });
        break;
      }
      case "br":
        saida.push({ ...estilo, texto: "\n" });
        break;
      case "image":
        if (t.text) saida.push({ ...estilo, italico: true, texto: `[${t.text}]` });
        break;
      case "html":
        saida.push({ ...estilo, texto: decodificar(t.text.replace(/<[^>]+>/g, "")) });
        break;
      default:
        if ("tokens" in t && t.tokens?.length) saida.push(...trechos(t.tokens, estilo));
        else if ("text" in t && typeof t.text === "string")
          saida.push({ ...estilo, texto: decodificar(t.text) });
    }
  }
  return saida;
}

const textoPlano = (tokens: Token[] | undefined) =>
  trechos(tokens)
    .map((t) => t.texto)
    .join("");

/// Título no pé da página fica sozinho; melhor abrir a próxima.
function garantirEspaco(doc: Doc, altura: number) {
  if (doc.y + altura > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

type Onde = { recuo: number; cor: string };

/// Escreve um parágrafo de trechos, trocando de fonte no meio da linha.
function escrever(
  doc: Doc,
  lista: Trecho[],
  onde: Onde,
  tamanho = CORPO,
  opcoes: PDFKit.Mixins.TextOptions = {},
) {
  const trechosComTexto = lista.filter((t) => t.texto);
  if (!trechosComTexto.length) return;
  const x = doc.page.margins.left + onde.recuo;
  const largura = doc.page.width - doc.page.margins.right - x;
  trechosComTexto.forEach((t, i) => {
    doc
      .font(fonteDo(t))
      .fontSize(t.codigo ? tamanho - 1 : tamanho)
      .fillColor(t.link ? ACENTO : onde.cor);
    const continua = i < trechosComTexto.length - 1;
    const comum = {
      ...opcoes,
      width: largura,
      lineGap: ENTRELINHA,
      continued: continua,
      link: t.link ?? undefined,
      underline: Boolean(t.link),
    };
    if (i === 0) doc.text(t.texto, x, doc.y, comum);
    else doc.text(t.texto, comum);
  });
}

function bloco(doc: Doc, t: Token, onde: Onde) {
  const x = doc.page.margins.left + onde.recuo;
  const largura = doc.page.width - doc.page.margins.right - x;

  switch (t.type) {
    case "heading": {
      const tamanho = TITULOS[t.depth] ?? CORPO;
      garantirEspaco(doc, tamanho * 2 + 60);
      if (doc.y > doc.page.margins.top + 1) doc.y += t.depth <= 2 ? 12 : 8;
      escrever(doc, trechos(t.tokens, { negrito: true }), onde, tamanho, {
        lineGap: 2,
      });
      doc.y += t.depth === 1 ? 10 : 5;
      break;
    }
    case "paragraph":
      escrever(doc, trechos(t.tokens), onde);
      doc.y += 7;
      break;
    case "text":
      escrever(doc, "tokens" in t && t.tokens ? trechos(t.tokens) : trechos([t]), onde);
      doc.y += 3;
      break;
    case "list":
      lista(doc, t as Tokens.List, onde);
      doc.y += 4;
      break;
    case "blockquote": {
      const inicio = { y: doc.y, pagina: doc.bufferedPageRange().count };
      for (const filho of (t as Tokens.Blockquote).tokens) {
        bloco(doc, filho, { recuo: onde.recuo + 14, cor: TINTA_2 });
      }
      // O fio da citação, se ela coube na mesma página.
      if (doc.bufferedPageRange().count === inicio.pagina) {
        doc
          .moveTo(x + 3, inicio.y + 1)
          .lineTo(x + 3, doc.y - 8)
          .lineWidth(2)
          .strokeColor(FIO)
          .stroke();
      }
      break;
    }
    case "code": {
      const texto = decodificar((t as Tokens.Code).text);
      doc
        .font(cabeNoCourier(texto) ? "Courier" : REGULAR)
        .fontSize(8.8)
        .fillColor(TINTA)
        .text(texto, x + 10, doc.y, { width: largura - 10, lineGap: 2 });
      doc.y += 8;
      break;
    }
    case "table":
      tabela(doc, t as Tokens.Table, x, largura);
      break;
    case "hr": {
      garantirEspaco(doc, 20);
      const y = doc.y + 6;
      doc.moveTo(x, y).lineTo(x + largura, y).lineWidth(0.6).strokeColor(FIO).stroke();
      doc.y = y + 12;
      break;
    }
    case "html":
      escrever(doc, [{ texto: decodificar(t.text.replace(/<[^>]+>/g, "")).trim() }], onde);
      doc.y += 7;
      break;
    case "space":
      break;
    default:
      if ("tokens" in t && t.tokens?.length) {
        escrever(doc, trechos(t.tokens), onde);
        doc.y += 7;
      }
  }
}

function lista(doc: Doc, t: Tokens.List, onde: Onde) {
  let numero = typeof t.start === "number" ? t.start : 1;
  const recuo = t.ordered ? 20 : 14;
  for (const item of t.items) {
    garantirEspaco(doc, 18);
    const x = doc.page.margins.left + onde.recuo;
    const y = doc.y;
    doc
      .font(REGULAR)
      .fontSize(CORPO)
      .fillColor(t.ordered ? onde.cor : TINTA_2)
      .text(t.ordered ? `${numero++}.` : "•", x, y, { width: recuo, lineBreak: false });
    doc.y = y;
    for (const filho of item.tokens) {
      bloco(doc, filho, { recuo: onde.recuo + recuo, cor: onde.cor });
    }
    // Item "solto" (com parágrafo) já deu o seu espaço; o apertado, não.
    if (!item.loose) doc.y += 1;
  }
}

function tabela(doc: Doc, t: Tokens.Table, x: number, largura: number) {
  garantirEspaco(doc, 60);
  doc.font(REGULAR).fontSize(8.6).fillColor(TINTA);
  const celula = (tokens: Token[], cabecalho: boolean) => ({
    text: textoPlano(tokens),
    ...(cabecalho ? { font: { src: NEGRITO }, backgroundColor: "#f1f3f8" } : {}),
  });
  doc.table({
    position: { x, y: doc.y + 2 },
    maxWidth: largura,
    defaultStyle: { border: 0.6, borderColor: FIO, padding: [3, 5, 3, 5] },
    data: [
      t.header.map((c) => celula(c.tokens, true)),
      ...t.rows.map((linha) => linha.map((c) => celula(c.tokens, false))),
    ],
  });
  doc.x = doc.page.margins.left;
  doc.y += 10;
}

/// O PDF traduzido, inteiro, em memória.
export async function montarPdf(
  markdown: string,
  { titulo, nome }: { titulo: string; nome: string },
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 64, bottom: 64, left: 70, right: 70 },
    bufferPages: true,
    lang: "pt-BR",
    displayTitle: true,
    info: { Title: titulo, Subject: `Tradução de ${nome}.pdf`, Creator: "Eslen Books" },
  });
  doc.registerFont(REGULAR, path.join(FONTES, "LiberationSans-Regular.ttf"));
  doc.registerFont(NEGRITO, path.join(FONTES, "LiberationSans-Bold.ttf"));
  doc.registerFont(ITALICO, path.join(FONTES, "LiberationSans-Italic.ttf"));
  doc.registerFont(NEGRITO_ITALICO, path.join(FONTES, "LiberationSans-BoldItalic.ttf"));

  const pedacos: Buffer[] = [];
  doc.on("data", (p: Buffer) => pedacos.push(p));
  const pronto = new Promise<void>((resolver, rejeitar) => {
    doc.on("end", resolver);
    doc.on("error", rejeitar);
  });

  // A linha de cima da primeira página diz de onde veio.
  doc
    .font(NEGRITO)
    .fontSize(7.5)
    .fillColor(ACENTO)
    .text("TRADUZIDO PARA O PORTUGUÊS", { characterSpacing: 0.8 });
  doc
    .font(REGULAR)
    .fontSize(8)
    .fillColor(TINTA_2)
    .text(`Tradução feita por IA de “${nome}.pdf”. Na dúvida, confira o original.`);
  doc.y += 14;

  const tokens = new Lexer({ gfm: true }).lex(markdown);
  // Sem título no texto, o nome do arquivo faz as vezes dele.
  if (!tokens.some((t) => t.type === "heading" && t.depth === 1)) {
    bloco(doc, { type: "heading", depth: 1, raw: "", text: titulo, tokens: [
      { type: "text", raw: titulo, text: titulo },
    ] } as Tokens.Heading, { recuo: 0, cor: TINTA });
  }
  for (const t of tokens) bloco(doc, t, { recuo: 0, cor: TINTA });

  // Rodapé em todas as páginas, com a margem de baixo zerada para escrever
  // dentro dela sem o pdfkit abrir outra página.
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const margem = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 40;
    const largura = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    doc
      .font(REGULAR)
      .fontSize(7.5)
      .fillColor(TINTA_2)
      .text(titulo, doc.page.margins.left, y, {
        width: largura - 60,
        lineBreak: false,
        ellipsis: true,
      })
      .text(`${i + 1} de ${count}`, doc.page.margins.left, y, {
        width: largura,
        align: "right",
        lineBreak: false,
      });
    doc.page.margins.bottom = margem;
  }

  doc.end();
  await pronto;
  return Buffer.concat(pedacos);
}
