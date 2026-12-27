/// O texto do OCR no leitor: carrega o que o servidor reconheceu e monta, a
/// partir das palavras e posições, o mesmo formato de conteúdo que o pdf.js
/// tira do PDF. A camada de texto do pdf.js desenha as duas coisas igual —
/// seleção, grifo e busca funcionam sem saber de onde veio o texto.

import type { TextContent } from "pdfjs-dist/types/src/display/api";
import type { LinhaOcr } from "@/lib/ocr";

export type { LinhaOcr };

export type PaginaOcr = { pagina: number; texto: string; linhas: LinhaOcr[] };

export type EstadoOcr = {
  total: number;
  feitas: number;
  rodando: boolean;
  erro: string | null;
  /// Mais de um terço do livro sem texto legível.
  precisa: boolean;
};

export type ConteudoOcr = EstadoOcr & {
  paginas: PaginaOcr[];
  capitulos: { titulo: string; inicio: number; fim: number }[];
};

export async function carregarOcr(livro: string): Promise<ConteudoOcr | null> {
  const r = await fetch(`/api/livros/${livro}/ocr?conteudo=1`).catch(() => null);
  return r?.ok ? r.json() : null;
}

export async function consultarOcr(livro: string): Promise<EstadoOcr | null> {
  const r = await fetch(`/api/livros/${livro}/ocr`).catch(() => null);
  return r?.ok ? r.json() : null;
}

export async function iniciarOcr(livro: string): Promise<EstadoOcr | null> {
  const r = await fetch(`/api/livros/${livro}/ocr`, { method: "POST" }).catch(() => null);
  return r?.ok ? { ...(await r.json()), precisa: true } : null;
}

const FONTE = "sans-serif";
let ascenteGuardado: number | null = null;

/// A fração da altura da letra acima da linha de base, medida como o pdf.js
/// mede: é com ela que ele sobe cada palavra a partir da base.
function ascente() {
  if (ascenteGuardado !== null) return ascenteGuardado;
  const ctx = document.createElement("canvas").getContext("2d");
  let razao = 0.8;
  if (ctx) {
    ctx.font = `30px ${FONTE}`;
    const m = ctx.measureText("");
    const sobe = m.fontBoundingBoxAscent;
    const desce = Math.abs(m.fontBoundingBoxDescent);
    if (sobe) razao = sobe / (sobe + desce);
  }
  ascenteGuardado = razao;
  return razao;
}

/// As linhas do OCR como conteúdo de texto do pdf.js, em unidades do PDF.
///
/// Cada palavra é um pedaço, com o espaço seguinte dentro dele e largura até
/// a próxima palavra — assim a seleção corre a linha inteira sem buraco. A
/// altura de todas as palavras é a da linha, e o alto da palavra fica no
/// alto da linha: o grifo sai como uma faixa reta.
export function conteudoDoOcr(
  linhas: LinhaOcr[],
  pagina: { pageX: number; pageY: number; pageWidth: number; pageHeight: number },
): TextContent {
  const { pageX, pageY, pageWidth: L, pageHeight: A } = pagina;
  const sobe = ascente();
  const items: TextContent["items"] = [];

  for (const [, y, , altura, palavras] of linhas) {
    const tamanho = altura * A;
    const base = pageY + A - (y * A + tamanho * sobe);
    palavras.forEach(([x, largura, texto], i) => {
      const ultima = i === palavras.length - 1;
      const ate = ultima ? x + largura : palavras[i + 1][0];
      items.push({
        str: ultima ? texto : `${texto} `,
        dir: "ltr",
        transform: [tamanho, 0, 0, tamanho, pageX + x * L, base],
        width: Math.max(ate - x, largura) * L,
        height: tamanho,
        fontName: "ocr",
        hasEOL: ultima,
      });
    });
  }

  return {
    items,
    styles: {
      ocr: { fontFamily: FONTE, ascent: sobe, descent: sobe - 1, vertical: false },
    },
    lang: null,
  } as unknown as TextContent;
}
