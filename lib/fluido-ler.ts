import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { LinhaOcr } from "./ocr";
import { recursosPdfServidor } from "./pdf-recursos-servidor";
import { montarEpub, type DadosDoLivro } from "./fluido-epub";
import {
  montarLivro,
  textoDe,
  type Capitulo,
  type ItemSumario,
  type Linha,
  type PaginaLida,
  type Trecho,
} from "./fluido-montar";

/// Lê uma página de PDF para o livro fluido: cada linha com posição, tamanho
/// e estilo da letra (itálico e negrito saem do nome da fonte), e onde estão
/// as imagens. Página sem texto legível usa as linhas do OCR, quando houver.
/// Posições em pontos, a partir do canto de cima à esquerda.

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

type Pedaco = {
  x: number;
  fim: number;
  y: number;
  tamanho: number;
  texto: string;
  fonte: string;
};

export type Caixa = { x0: number; y0: number; x1: number; y1: number };

/// "ABCDEF+Minion-BoldIt" → negrito e itálico. O prefixo de seis letras é
/// do subconjunto embutido e não diz nada.
function estiloDaFonte(nome: string) {
  const n = nome.replace(/^[A-Z]{6}\+/, "");
  return {
    italico: /italic|oblique|kursiv|[-_,](it|ital|i)$|(bold|semibold|medium|black)it\b/i.test(n),
    negrito: /bold|black|heavy|semibold|demibold|[-_,](bd|b|sb)$/i.test(n),
  };
}

function mesmoEstilo(a: Trecho, b: Trecho) {
  return !!a.italico === !!b.italico && !!a.negrito === !!b.negrito && !!a.sobrescrito === !!b.sobrescrito;
}

/// Junta os pedaços de texto em linhas: mesma linha de base, com folga para
/// o número de nota, que sobe um pouco.
function agrupar(pedacos: Pedaco[], estilos: Map<string, { italico: boolean; negrito: boolean }>) {
  const ordenados = [...pedacos].sort((a, b) => a.y - b.y || a.x - b.x);
  const grupos: Pedaco[][] = [];
  for (const p of ordenados) {
    const atual = grupos.at(-1);
    const base = atual?.reduce((m, q) => (q.tamanho > m.tamanho ? q : m), atual[0]);
    if (atual && base && Math.abs(p.y - base.y) <= 0.45 * Math.max(base.tamanho, p.tamanho)) {
      atual.push(p);
    } else {
      grupos.push([p]);
    }
  }

  const linhas: Linha[] = [];
  for (const grupo of grupos) {
    grupo.sort((a, b) => a.x - b.x);
    // Corpo da linha: o tamanho que tem mais letras.
    const letras = new Map<number, number>();
    for (const p of grupo) {
      const t = Math.round(p.tamanho * 2) / 2;
      letras.set(t, (letras.get(t) ?? 0) + p.texto.trim().length);
    }
    const tamanho = [...letras].sort((a, b) => b[1] - a[1])[0][0];
    const doCorpo = grupo.filter((p) => Math.abs(p.tamanho - tamanho) <= 0.5);
    const y = doCorpo[Math.floor(doCorpo.length / 2)].y;

    const trechos: Trecho[] = [];
    let anterior: Pedaco | null = null;
    for (const p of grupo) {
      const estilo = estilos.get(p.fonte) ?? { italico: false, negrito: false };
      const sobrescrito =
        p.tamanho < tamanho * 0.8 && p.y < y - tamanho * 0.15 && p.texto.trim().length <= 4;
      let texto = p.texto;
      if (anterior) {
        const vao = p.x - anterior.fim;
        const temEspaco = /\s$/.test(anterior.texto) || /^\s/.test(texto);
        if (!temEspaco && vao > tamanho * 0.18) texto = " " + texto;
      }
      const trecho: Trecho = { texto, ...estilo, ...(sobrescrito ? { sobrescrito } : {}) };
      const ultimo = trechos.at(-1);
      if (ultimo && mesmoEstilo(ultimo, trecho)) ultimo.texto += trecho.texto;
      else trechos.push(trecho);
      anterior = p;
    }
    for (const t of trechos) t.texto = t.texto.replace(/\s+/g, " ");
    if (trechos[0]) trechos[0].texto = trechos[0].texto.trimStart();
    const ultimo = trechos.at(-1);
    if (ultimo) ultimo.texto = ultimo.texto.trimEnd();
    const limpos = trechos.filter((t) => t.texto);
    if (!limpos.length) continue;

    linhas.push({
      x: grupo[0].x,
      direita: Math.max(...grupo.map((p) => p.fim)),
      y,
      tamanho,
      trechos: limpos,
    });
  }
  return linhas;
}

/// Onde as imagens são pintadas na página, seguindo a matriz de transformação
/// pela lista de operações do pdf.js. Cada imagem é desenhada no quadrado
/// unitário, esticado pela matriz corrente.
function caixasDeImagem(
  pdfjs: Pdfjs,
  ops: { fnArray: number[]; argsArray: unknown[] },
  transformacao: number[],
): Caixa[] {
  const { OPS, Util } = pdfjs;
  const pilha: number[][] = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const caixas: Caixa[] = [];
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i] as unknown[];
    switch (fn) {
      case OPS.save:
        pilha.push(ctm);
        break;
      case OPS.restore:
        ctm = pilha.pop() ?? ctm;
        break;
      case OPS.transform:
        ctm = Util.transform(ctm, args as number[]);
        break;
      case OPS.paintFormXObjectBegin:
        pilha.push(ctm);
        if (Array.isArray(args?.[0])) ctm = Util.transform(ctm, args[0] as number[]);
        break;
      case OPS.paintFormXObjectEnd:
        ctm = pilha.pop() ?? ctm;
        break;
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject:
      case OPS.paintImageMaskXObject: {
        const m = Util.transform(transformacao, ctm);
        const cantos = [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ].map(([a, b]) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]);
        const xs = cantos.map((c) => c[0]);
        const ys = cantos.map((c) => c[1]);
        caixas.push({
          x0: Math.min(...xs),
          y0: Math.min(...ys),
          x1: Math.max(...xs),
          y1: Math.max(...ys),
        });
        break;
      }
    }
  });
  return caixas;
}

/// As linhas do OCR em pontos. A altura da linha do tesseract muda com as
/// letras dela (com e sem perna, com e sem acento): o corpo da página é a
/// mediana, e só linha bem mais alta que isso guarda a própria — é título.
function linhasDoOcr(ocr: LinhaOcr[], largura: number, altura: number): Linha[] {
  const alturas = ocr.map((l) => l[3] * altura).sort((a, b) => a - b);
  const mediana = alturas[Math.floor(alturas.length / 2)] ?? 12;
  return ocr
    .map(([x, y, l, h, palavras]) => {
      const alta = h * altura > mediana * 1.6;
      const tamanho = alta ? h * altura : mediana;
      return {
        x: x * largura,
        direita: (x + l) * largura,
        // O topo varia menos que o pé (quase toda linha tem letra alta).
        y: y * altura + tamanho,
        tamanho,
        trechos: [{ texto: palavras.map((p) => p[2]).join(" ") }],
      };
    })
    .filter((l) => l.trechos[0].texto.trim())
    .sort((a, b) => a.y - b.y);
}

export type Lida = { pagina: PaginaLida; imagens: Caixa[] };

/// Lê a página `n`. `ocr` são as linhas que o OCR achou nela, para quando o
/// texto do PDF é ilegível; `legivel` diz se o texto do PDF serve.
export async function lerPagina(
  pdfjs: Pdfjs,
  doc: PDFDocumentProxy,
  n: number,
  legivel: (texto: string) => boolean,
  ocr: LinhaOcr[] | null,
): Promise<Lida> {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1 });
  // A lista de operações carrega as fontes (para o nome, que diz itálico e
  // negrito) e mostra onde as imagens são pintadas.
  const ops = await page.getOperatorList();
  const conteudo = await page.getTextContent();

  const estilos = new Map<string, { italico: boolean; negrito: boolean }>();
  const pedacos: Pedaco[] = [];
  for (const item of conteudo.items) {
    if (!("str" in item) || !item.str) continue;
    const t = pdfjs.Util.transform(vp.transform, item.transform);
    // Texto girado (lombada, carimbo na margem) não é do corpo.
    if (Math.abs(t[1]) > Math.abs(t[0]) * 0.05 || t[0] <= 0) continue;
    if (!estilos.has(item.fontName)) {
      let nome = "";
      try {
        nome = (page.commonObjs.get(item.fontName) as { name?: string })?.name ?? "";
      } catch {
        // fonte que não carregou: fica sem estilo
      }
      estilos.set(item.fontName, estiloDaFonte(nome));
    }
    const tamanho = Math.hypot(t[2], t[3]);
    if (tamanho < 1) continue;
    pedacos.push({
      x: t[4],
      fim: t[4] + item.width * vp.scale,
      y: t[5],
      tamanho,
      texto: item.str,
      fonte: item.fontName,
    });
  }

  const textoPuro = pedacos.map((p) => p.texto).join(" ");
  let linhas: Linha[];
  let ocrUsado = false;
  if (legivel(textoPuro)) {
    linhas = agrupar(pedacos, estilos);
  } else if (ocr?.length) {
    linhas = linhasDoOcr(ocr, vp.width, vp.height);
    ocrUsado = true;
  } else {
    linhas = [];
  }

  const imagens = caixasDeImagem(pdfjs, ops, vp.transform);
  page.cleanup();
  return {
    pagina: {
      numero: n,
      largura: vp.width,
      altura: vp.height,
      linhas,
      figuras: [],
      ocr: ocrUsado,
      letras: textoPuro.replace(/\s/g, "").length,
    },
    imagens,
  };
}

type Tela = { toBuffer: (tipo: string, qualidade?: number) => Buffer; width: number; height: number };
type Fabrica = {
  create: (w: number, h: number) => { canvas: Tela & { getContext: (t: "2d") => unknown } };
};

/// Recorta as imagens da página, desenhada em 2x: sai a figura como está no
/// livro, com o que houver desenhado por cima dela.
export async function recortarImagens(doc: PDFDocumentProxy, n: number, caixas: Caixa[]) {
  const page: PDFPageProxy = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const escala = Math.min(2, 1800 / base.width);
  const vp = page.getViewport({ scale: escala });
  const fabrica = (doc as unknown as { canvasFactory: Fabrica }).canvasFactory;
  const { canvas } = fabrica.create(Math.ceil(vp.width), Math.ceil(vp.height));
  await page.render({
    canvas: canvas as unknown as HTMLCanvasElement,
    viewport: vp,
    background: "#ffffff",
  }).promise;

  const recortes: Buffer[] = [];
  for (const c of caixas) {
    const x = Math.max(0, Math.floor(c.x0 * escala));
    const y = Math.max(0, Math.floor(c.y0 * escala));
    const l = Math.min(canvas.width - x, Math.ceil((c.x1 - c.x0) * escala));
    const a = Math.min(canvas.height - y, Math.ceil((c.y1 - c.y0) * escala));
    const { canvas: recorte } = fabrica.create(l, a);
    const ctx = recorte.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(canvas as unknown as CanvasImageSource, x, y, l, a, 0, 0, l, a);
    recortes.push(recorte.toBuffer("image/jpeg", 85));
  }
  page.cleanup();
  return recortes;
}

/* ---------------- o PDF inteiro ---------------- */

/// O sumário do PDF (os marcadores do arquivo), em dois níveis.
async function lerSumario(doc: PDFDocumentProxy): Promise<ItemSumario[]> {
  const saida: ItemSumario[] = [];
  type No = { title: string; dest: unknown; items?: No[] };
  async function visitar(itens: No[] | null | undefined, nivel: number) {
    for (const item of itens ?? []) {
      try {
        const destino = typeof item.dest === "string" ? await doc.getDestination(item.dest) : item.dest;
        if (Array.isArray(destino) && destino[0] != null) {
          const ref = destino[0];
          const pagina =
            typeof ref === "number" ? ref + 1 : (await doc.getPageIndex(ref as never)) + 1;
          if (item.title?.trim()) saida.push({ titulo: item.title.trim(), pagina, nivel });
        }
      } catch {
        // destino quebrado: a entrada fica de fora
      }
      if (nivel < 1) await visitar(item.items, nivel + 1);
    }
  }
  await visitar((await doc.getOutline()) as No[] | null, 0);
  return saida;
}

/// Imagem que entra no livro: grande o bastante para ser figura (não
/// enfeite), e que não seja o fundo da página — PDF escaneado com texto por
/// cima tem a página inteira como imagem — nem a capa.
function figurasQueContam(caixas: Caixa[], pagina: PaginaLida) {
  const { largura, altura } = pagina;
  const vistas = new Set<string>();
  return caixas
    .map((c) => ({
      x0: Math.max(0, c.x0),
      y0: Math.max(0, c.y0),
      x1: Math.min(largura, c.x1),
      y1: Math.min(altura, c.y1),
    }))
    .filter((c) => {
      const l = c.x1 - c.x0;
      const a = c.y1 - c.y0;
      if (l < largura * 0.12 || a < altura * 0.05) return false;
      const area = (l * a) / (largura * altura);
      if (area >= 0.6 && pagina.linhas.length > 3) return false;
      if (pagina.numero === 1 && area >= 0.4) return false;
      const chave = [c.x0, c.y0, c.x1, c.y1].map(Math.round).join(",");
      if (vistas.has(chave)) return false;
      vistas.add(chave);
      return true;
    })
    .slice(0, 6);
}

/// Português ou inglês, pelas palavras mais comuns — para a hifenização do
/// leitor, quando o livro não diz a língua.
function linguaDoTexto(paginas: PaginaLida[]) {
  let pt = 0;
  let en = 0;
  for (const p of paginas.slice(0, 40)) {
    for (const l of p.linhas) {
      const t = ` ${textoDe(l).toLowerCase()} `;
      pt += (t.match(/ (que|não|uma|para|com|ele|ela|mas) /g) ?? []).length;
      en += (t.match(/ (the|and|that|with|was|his|her|but) /g) ?? []).length;
    }
  }
  return en > pt ? "en" : "pt";
}

export type Conversao = {
  epub: Buffer;
  capitulos: Capitulo[];
  paginas: number;
};

/// O PDF inteiro em EPUB fluido.
export async function converterPdf(
  dados: Uint8Array,
  opcoes: {
    id: string;
    titulo: string;
    autor: string | null;
    lingua: string | null;
    capa: DadosDoLivro["capa"];
    ocr: Map<number, LinhaOcr[]>;
    legivel: (texto: string) => boolean;
    aoAvancar?: (feitas: number, total: number) => void;
    /// Mexe nos capítulos antes de virarem EPUB — a correção do português.
    /// Pode demorar: o PDF já foi solto quando ela roda.
    revisar?: (capitulos: Capitulo[]) => Promise<void>;
  },
): Promise<Conversao> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarefa = pdfjs.getDocument({
    data: dados,
    ...recursosPdfServidor(),
    disableFontFace: true,
    useSystemFonts: false,
  });
  const doc = await tarefa.promise;
  try {
    const sumario = await lerSumario(doc);
    const paginas: PaginaLida[] = [];
    const figuras = new Map<string, Buffer>();
    for (let n = 1; n <= doc.numPages; n++) {
      const { pagina, imagens } = await lerPagina(pdfjs, doc, n, opcoes.legivel, opcoes.ocr.get(n) ?? null);
      const boas = figurasQueContam(imagens, pagina);
      if (boas.length) {
        const recortes = await recortarImagens(doc, n, boas);
        boas.forEach((c, i) => {
          const nome = `fig-${n}-${i + 1}.jpg`;
          figuras.set(nome, recortes[i]);
          pagina.figuras.push({ y: c.y0, fim: c.y1, arquivo: nome, largura: (c.x1 - c.x0) / pagina.largura });
        });
      }
      paginas.push(pagina);
      opcoes.aoAvancar?.(n, doc.numPages);
    }
    const total = doc.numPages;
    await tarefa.destroy().catch(() => {});

    const capitulos = montarLivro(paginas, sumario);
    await opcoes.revisar?.(capitulos);
    const lingua = (opcoes.lingua?.slice(0, 2).toLowerCase() || linguaDoTexto(paginas)).replace(/[^a-z]/g, "") || "pt";
    const epub = await montarEpub(capitulos, {
      id: opcoes.id,
      titulo: opcoes.titulo,
      autor: opcoes.autor,
      lingua,
      capa: opcoes.capa,
      figuras,
      paginas: total,
    });
    return { epub, capitulos, paginas: total };
  } finally {
    await tarefa.destroy().catch(() => {});
  }
}
