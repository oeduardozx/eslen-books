import { numeroDoTitulo, paraRomano } from "./legibilidade";
import { assinatura, soNumeroDePagina } from "./traducao";

/// Refaz um livro de PDF como texto corrido — o que o Kindle chama de livro
/// "refluível": em vez de páginas fixas, parágrafos, títulos e capítulos, que
/// o leitor diagrama na letra, no tamanho e na margem que a pessoa escolher.
///
/// O PDF não sabe o que é parágrafo: guarda pedaços de texto com posição.
/// Aqui as linhas viram parágrafos de novo — pela distância entre elas, pelo
/// recuo da primeira linha, pela linha curta que fecha a frase, pelo tamanho
/// da letra — e saem cabeçalho, rodapé, número de página, sumário impresso e
/// a hifenização de fim de linha. Funções puras: recebem as páginas já lidas
/// (`fluido-ler.ts`) e devolvem os capítulos em blocos.

export type Trecho = {
  texto: string;
  italico?: boolean;
  negrito?: boolean;
  sobrescrito?: boolean;
};

/// Uma linha da página, em pontos a partir do canto de cima à esquerda. `y`
/// é a linha de base; `tamanho`, o corpo da letra que domina a linha.
export type Linha = {
  x: number;
  direita: number;
  y: number;
  tamanho: number;
  trechos: Trecho[];
};

/// Imagem recortada da página, já gravada com o nome `arquivo`. `largura` é a
/// fração da largura da página que ela ocupava.
export type Figura = { y: number; fim: number; arquivo: string; largura: number };

export type PaginaLida = {
  numero: number;
  largura: number;
  altura: number;
  /// De cima para baixo.
  linhas: Linha[];
  figuras: Figura[];
  /// As linhas vieram do OCR, não do texto do PDF.
  ocr: boolean;
  /// Letras de texto (legível ou não) que o PDF tem na página.
  letras: number;
};

export type Bloco =
  | { tipo: "titulo"; nivel: 1 | 2 | 3; trechos: Trecho[]; pagina: number }
  | {
      tipo: "paragrafo";
      trechos: Trecho[];
      pagina: number;
      estilo?: "citacao" | "centro" | "nota";
    }
  | { tipo: "item"; trechos: Trecho[]; pagina: number }
  | { tipo: "cena"; pagina: number }
  | { tipo: "figura"; arquivo: string; largura: number; pagina: number };

/// Uma entrada do sumário do PDF (os marcadores do arquivo).
export type ItemSumario = { titulo: string; pagina: number; nivel: number };

export type Capitulo = {
  titulo: string;
  blocos: Bloco[];
  /// Notas de rodapé das páginas do capítulo, que vão para o fim dele.
  notas: Bloco[];
  /// Seções de dentro do capítulo que o sumário do PDF lista: o índice do
  /// bloco onde cada uma começa.
  secoes: { titulo: string; bloco: number }[];
};

export const textoDe = (l: { trechos: Trecho[] }) => l.trechos.map((t) => t.texto).join("");

function moda(valores: number[], passo: number, pesos?: number[]) {
  const conta = new Map<number, number>();
  valores.forEach((v, i) => {
    const k = Math.round(v / passo) * passo;
    conta.set(k, (conta.get(k) ?? 0) + (pesos?.[i] ?? 1));
  });
  let melhor: number | null = null;
  let maximo = 0;
  for (const [k, c] of conta) {
    if (c > maximo) {
      maximo = c;
      melhor = k;
    }
  }
  return melhor;
}

function percentil(valores: number[], p: number) {
  if (!valores.length) return null;
  const ordem = [...valores].sort((a, b) => a - b);
  return ordem[Math.min(ordem.length - 1, Math.floor(ordem.length * p))];
}

/* ---------------- medidas do livro ---------------- */

/// A margem esquerda da página: o x mais à esquerda que se repete em boa
/// parte das linhas. Não a moda — numa página com uma lista longa, há mais
/// linhas recuadas que na margem.
function margemEsquerda(xs: number[]) {
  const conta = new Map<number, number>();
  for (const x of xs) conta.set(Math.round(x), (conta.get(Math.round(x)) ?? 0) + 1);
  const minimo = Math.max(2, xs.length * 0.15);
  const frequentes = [...conta].filter(([, c]) => c >= minimo).map(([x]) => x);
  return frequentes.length ? Math.min(...frequentes) : (moda(xs, 1) ?? Math.min(...xs));
}

/// O jeito da página do livro, medido nele mesmo: o corpo do texto, a
/// distância entre linhas de um mesmo parágrafo, as margens de cada página, o
/// recuo da primeira linha. Página do OCR mede à parte — a altura de linha
/// do tesseract não é o corpo da letra do PDF.
type Medidas = {
  corpo: number;
  entrelinha: number;
  /// Recuo típico da primeira linha do parágrafo, ou nulo se o livro não recua.
  recuo: number | null;
  /// Texto justificado: as linhas do corpo terminam todas no mesmo ponto.
  justificado: boolean;
  margem: Map<number, number>;
  direita: Map<number, number>;
};

function medir(paginas: PaginaLida[]): Medidas {
  const tamanhos: number[] = [];
  const pesos: number[] = [];
  for (const p of paginas) {
    for (const l of p.linhas) {
      tamanhos.push(l.tamanho);
      pesos.push(textoDe(l).length);
    }
  }
  const corpo = moda(tamanhos, 0.5, pesos) ?? 10;
  const doCorpo = (l: Linha) => Math.abs(l.tamanho - corpo) <= corpo * 0.12;

  const distancias: number[] = [];
  for (const p of paginas) {
    for (let i = 1; i < p.linhas.length; i++) {
      const [a, b] = [p.linhas[i - 1], p.linhas[i]];
      if (!doCorpo(a) || !doCorpo(b)) continue;
      const d = b.y - a.y;
      if (d > corpo * 0.9 && d < corpo * 2.6) distancias.push(d);
    }
  }
  const entrelinha = moda(distancias, 0.25) ?? corpo * 1.25;

  // Margens por página; página com pouco texto usa as das páginas de mesma
  // paridade (livro impresso alterna margem de página par e ímpar).
  const margem = new Map<number, number>();
  const direita = new Map<number, number>();
  const porParidade: { x: number[]; d: number[] }[] = [
    { x: [], d: [] },
    { x: [], d: [] },
  ];
  for (const p of paginas) {
    const corpoDaPagina = p.linhas.filter(doCorpo);
    if (corpoDaPagina.length < 4) continue;
    const x = margemEsquerda(corpoDaPagina.map((l) => l.x));
    const d = percentil(
      corpoDaPagina.map((l) => l.direita),
      0.9,
    )!;
    margem.set(p.numero, x);
    direita.set(p.numero, d);
    porParidade[p.numero % 2].x.push(x);
    porParidade[p.numero % 2].d.push(d);
  }
  for (const p of paginas) {
    if (margem.has(p.numero)) continue;
    const par = porParidade[p.numero % 2].x.length ? porParidade[p.numero % 2] : porParidade[1 - (p.numero % 2)];
    margem.set(p.numero, moda(par.x, 1) ?? Math.min(...p.linhas.map((l) => l.x), p.largura * 0.1));
    direita.set(p.numero, percentil(par.d, 0.5) ?? p.largura * 0.9);
  }

  // Recuo: linha de corpo mais para dentro que a anterior e a seguinte,
  // que estão na margem — o desenho da primeira linha de um parágrafo.
  const recuos: number[] = [];
  const folgas: number[] = [];
  let linhasDoCorpo = 0;
  for (const p of paginas) {
    const m = margem.get(p.numero)!;
    const d = direita.get(p.numero)!;
    p.linhas.forEach((l, i) => {
      if (!doCorpo(l)) return;
      linhasDoCorpo++;
      folgas.push(d - l.direita);
      const r = l.x - m;
      const antes = p.linhas[i - 1];
      const depois = p.linhas[i + 1];
      if (
        r > corpo * 0.5 &&
        r < corpo * 6 &&
        (!antes || Math.abs(antes.x - m) < corpo * 0.3) &&
        depois &&
        Math.abs(depois.x - m) < corpo * 0.3
      ) {
        recuos.push(r);
      }
    });
  }
  const recuo = recuos.length >= Math.max(3, linhasDoCorpo * 0.03) ? moda(recuos, 0.5) : null;
  const justificado = (percentil(folgas, 0.5) ?? 0) < corpo * 0.5;

  return { corpo, entrelinha, recuo, justificado, margem, direita };
}

/* ---------------- limpeza da página ---------------- */

const EM_BRANCO = /^(esta|this) (p[áa]gina|page)\b.{0,40}\b(em branco|blank)\b/i;
/// "Capítulo 3 ............ 45", "Introdução - - - - - 9": linha do sumário
/// impresso. O número de página não vale nada no livro fluido.
const PONTILHADO = /\s*(?:[.·…_\-–—]\s*){4,}\s*(\d+|[ivxlc]+)?\s*$/i;

/// Tira cabeçalho e rodapé: linha da borda que é só número de página, ou que
/// se repete (o número trocado por #) em boa parte das páginas por onde
/// passa. Título de capítulo no alto da página se repete também ("Capítulo
/// #"), mas espaçado — por isso conta a densidade, não só as vezes.
function tirarBordas(paginas: PaginaLida[], medidas: (p: PaginaLida) => Medidas) {
  const candidatas = (p: PaginaLida) => {
    const { corpo } = medidas(p);
    const idx: number[] = [];
    const n = p.linhas.length;
    for (let i = 0; i < Math.min(2, n); i++) {
      if (p.linhas[i].y < p.altura * 0.14 && p.linhas[i].tamanho <= corpo * 1.3) idx.push(i);
    }
    for (let i = Math.max(0, n - 2); i < n; i++) {
      if (p.linhas[i].y > p.altura * 0.86 && p.linhas[i].tamanho <= corpo * 1.3 && !idx.includes(i)) {
        idx.push(i);
      }
    }
    return idx;
  };

  const ondeAparece = new Map<string, number[]>();
  for (const p of paginas) {
    for (const i of candidatas(p)) {
      const a = assinatura(textoDe(p.linhas[i]));
      if (!ondeAparece.has(a)) ondeAparece.set(a, []);
      const lista = ondeAparece.get(a)!;
      if (lista.at(-1) !== p.numero) lista.push(p.numero);
    }
  }
  const repetida = (a: string) => {
    const paginasDela = ondeAparece.get(a) ?? [];
    if (paginasDela.length < (paginas.length < 12 ? 2 : 3)) return false;
    const vao = paginasDela.at(-1)! - paginasDela[0] + 1;
    return paginasDela.length >= vao * 0.3;
  };

  for (const p of paginas) {
    const fora = new Set(
      candidatas(p).filter((i) => {
        const t = textoDe(p.linhas[i]).trim();
        return soNumeroDePagina(t) || repetida(assinatura(t));
      }),
    );
    p.linhas = p.linhas.filter((l, i) => {
      if (fora.has(i)) return false;
      const t = textoDe(l).trim();
      return !(t.length < 90 && EM_BRANCO.test(t));
    });
    // Sumário impresso: a linha com pontilhado e número sai inteira.
    p.linhas = p.linhas.filter((l) => !PONTILHADO.test(textoDe(l)) || !/\d|[ivxlc]$/i.test(textoDe(l).trim()));
  }
}

const MARCA_DE_NOTA = /^(\d{1,3}|[*†‡§])(\s|\.|\)|$)/;

/// Notas de rodapé: linhas de letra menor no pé da página, abaixo do texto,
/// começando pelo número (ou asterisco) da nota. Saem do meio do texto e vão
/// para o fim do capítulo.
function separarNotas(p: PaginaLida, m: Medidas) {
  if (p.ocr) return [];
  const pequena = (l: Linha) => l.tamanho <= m.corpo * 0.88;
  let i = p.linhas.length;
  while (i > 0 && pequena(p.linhas[i - 1])) i--;
  if (i === p.linhas.length || i === 0) return [];
  // Precisa haver corpo de texto acima, e a primeira nota tem de parecer nota.
  const primeira = p.linhas[i];
  const acima = p.linhas[i - 1];
  const textoDaPrimeira = primeira.trechos[0]?.sobrescrito
    ? "1 " + textoDe(primeira)
    : textoDe(primeira);
  const separada = primeira.y - acima.y > m.entrelinha * 1.5;
  if (!MARCA_DE_NOTA.test(textoDaPrimeira) || !separada) return [];

  const notas = p.linhas.slice(i);
  p.linhas = p.linhas.slice(0, i);
  // Uma nota por marca no começo da linha.
  const grupos: Linha[][] = [];
  for (const l of notas) {
    const t = textoDe(l);
    if (!grupos.length || l.trechos[0]?.sobrescrito || MARCA_DE_NOTA.test(t)) grupos.push([l]);
    else grupos.at(-1)!.push(l);
  }
  return grupos;
}

/* ---------------- linhas em parágrafos ---------------- */

const FIM_DE_FRASE = /[.!?…:"”»'’)\]]$/;
/// Travessão e meia-risca ficam de fora: no Brasil, abrem fala de personagem.
const MARCADOR_LISTA = /^([•●▪■◦○◆►✓➢]\s*|\d{1,2}[.)]\s+|[a-z][)]\s+)/u;
const CENA = /^[\s*·•~#⁂◆❖✦]{1,12}$/;
const CLITICOS = new Set(
  "o a os as lo la los las no na nos nas me te se lhe lhes vos mo ma ta to sa so lha lho".split(" "),
);

/// Palavras inteiras do livro, tiradas do meio das linhas — onde não há
/// hifenização de quebra. Decidem se "bem-" + "vindo" fica com hífen.
function vocabulario(paginas: PaginaLida[]) {
  const palavras = new Set<string>();
  for (const p of paginas) {
    for (const l of p.linhas) {
      const partes = textoDe(l).split(/\s+/);
      for (const w of partes.slice(0, -1)) {
        const limpa = w.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
        if (limpa) palavras.add(limpa);
      }
    }
  }
  return palavras;
}

/// Emenda a linha seguinte ao parágrafo. Palavra quebrada no fim da linha
/// ("felici-" + "dade") volta inteira; hífen de verdade ("agradá-" + "la",
/// "bem-" + "vindo") fica.
function emendar(trechos: Trecho[], seguinte: Trecho[], vocab: Set<string>) {
  const ultimo = trechos.at(-1);
  const primeiro = seguinte[0];
  if (!ultimo || !primeiro) {
    trechos.push(...seguinte.map((t) => ({ ...t })));
    return;
  }
  const quebra = ultimo.texto.match(/(\p{L}+)[-‐­]$/u);
  const comeco = primeiro.texto.match(/^(\p{Ll}[\p{L}]*)/u);
  let juntar = " ";
  if (ultimo.texto.endsWith("­")) {
    ultimo.texto = ultimo.texto.slice(0, -1);
    juntar = "";
  } else if (quebra && comeco) {
    const antes = quebra[1].toLowerCase();
    const depois = comeco[1].toLowerCase();
    const comHifen = vocab.has(`${antes}-${depois}`);
    const semHifen = vocab.has(antes + depois);
    const manter =
      comHifen || (!semHifen && (CLITICOS.has(depois) || /[áéíóúâêô]$/.test(antes)));
    if (!manter) ultimo.texto = ultimo.texto.slice(0, -1);
    juntar = "";
  } else if (/\s$/.test(ultimo.texto) || /^\s/.test(primeiro.texto)) {
    juntar = "";
  }
  const novos = seguinte.map((t) => ({ ...t }));
  novos[0].texto = juntar + novos[0].texto;
  for (const t of novos) {
    const fim = trechos.at(-1)!;
    if (
      !!fim.italico === !!t.italico &&
      !!fim.negrito === !!t.negrito &&
      !!fim.sobrescrito === !!t.sobrescrito
    ) {
      fim.texto += t.texto;
    } else {
      trechos.push(t);
    }
  }
}

/// Linha de título pelo tamanho da letra: bem maior que o corpo, ou um
/// pouco maior e toda em negrito. No OCR o tamanho é a altura da linha, que
/// varia com as letras dela — só conta se for muito maior.
function ehTitulo(l: Linha, m: Medidas, ocr: boolean) {
  if (ocr) return l.tamanho >= m.corpo * 1.5;
  return (
    l.tamanho >= m.corpo * 1.18 ||
    (l.tamanho >= m.corpo * 1.08 && l.trechos.every((t) => t.negrito || !t.texto.trim()))
  );
}

type Grupo = {
  linhas: { linha: Linha; pagina: PaginaLida }[];
  /// O vão antes do grupo, em entrelinhas. Infinito no alto da página.
  antes: number;
};

type Peca =
  | { tipo: "grupo"; grupo: Grupo }
  | { tipo: "figura"; figura: Figura; pagina: number }
  | { tipo: "nota"; linhas: Linha[]; pagina: number };

/// As linhas do livro inteiro, em grupos que são parágrafos (ou títulos).
function agrupar(paginas: PaginaLida[], medidas: (p: PaginaLida) => Medidas) {
  const pecas: Peca[] = [];
  let aberto: Grupo | null = null;
  let anterior: { linha: Linha; pagina: PaginaLida } | null = null;
  let pendentes: Peca[] = [];

  const fechar = () => {
    if (aberto) pecas.push({ tipo: "grupo", grupo: aberto });
    aberto = null;
    pecas.push(...pendentes);
    pendentes = [];
  };

  for (const p of paginas) {
    const m = medidas(p);
    const notas = separarNotas(p, m);

    // Linhas e figuras na ordem em que aparecem na página.
    const coisas: ({ y: number } & ({ linha: Linha } | { figura: Figura }))[] = [
      ...p.linhas.map((linha) => ({ y: linha.y, linha })),
      ...p.figuras.map((figura) => ({ y: figura.fim, figura })),
    ].sort((a, b) => a.y - b.y);

    for (const coisa of coisas) {
      if ("figura" in coisa) {
        // A figura entra depois do parágrafo que ela interrompe.
        pendentes.push({ tipo: "figura", figura: coisa.figura, pagina: p.numero });
        continue;
      }
      const L = coisa.linha;
      const P = anterior as { linha: Linha; pagina: PaginaLida } | null;
      const mesma = P?.pagina === p;
      let novo = true;
      let vao = Infinity;

      if (P) {
        const mP = medidas(P.pagina);
        const parecido =
          Math.abs(L.tamanho - P.linha.tamanho) <= Math.max(L.tamanho, P.linha.tamanho) * 0.12;
        const passo = m.entrelinha * (L.tamanho / m.corpo);
        vao = mesma ? (L.y - P.linha.y) / passo : Infinity;
        const t = textoDe(L).trim();
        const tP = textoDe(P.linha).trim();
        const margemL = m.margem.get(p.numero)!;
        const margemP = mP.margem.get(P.pagina.numero)!;
        const direitaP = mP.direita.get(P.pagina.numero)!;
        const recuoL = L.x - margemL;
        const recuoP = P.linha.x - margemP;
        const curtaP = P.linha.direita < direitaP - mP.corpo * 2;
        // Bem curta: não chega a três quartos da largura do texto.
        const bemCurtaP = P.linha.direita - P.linha.x < (direitaP - margemP) * 0.75;
        const fechaFrase = FIM_DE_FRASE.test(tP);
        // Linha curta sozinha no alto da página, com um vão embaixo: título
        // ("IV"), não continuação do parágrafo da página anterior.
        const seguinte = p.linhas[p.linhas.indexOf(L) + 1];
        const sozinhaNoAlto =
          !mesma &&
          L.direita - L.x < (m.direita.get(p.numero)! - margemL) * 0.5 &&
          !!seguinte &&
          (seguinte.y - L.y) / passo > 1.35;

        if (!parecido) novo = true;
        else if (ehTitulo(L, m, p.ocr)) novo = !mesma || vao > 1.6;
        else if (mesma && (vao > 1.35 || vao < 0.5)) novo = true;
        else if (MARCADOR_LISTA.test(t) || CENA.test(t) || CENA.test(tP)) novo = true;
        else if (recuoL >= m.corpo * 0.6 && recuoL - recuoP >= m.corpo * 0.5 && recuoL < m.corpo * 8)
          novo = true;
        else if (curtaP && fechaFrase) novo = true;
        else if (curtaP && bemCurtaP && (mP.justificado || !mesma)) novo = true;
        else if (sozinhaNoAlto) novo = true;
        else if (/^[—–]/.test(t) && fechaFrase) novo = true;
        else novo = false;
      }

      if (novo || !aberto) {
        fechar();
        aberto = { linhas: [], antes: vao };
      }
      aberto!.linhas.push({ linha: L, pagina: p });
      anterior = { linha: L, pagina: p };
    }

    for (const n of notas) pendentes.push({ tipo: "nota", linhas: n, pagina: p.numero });
  }
  fechar();
  return pecas;
}

/* ---------------- grupos em blocos ---------------- */

const SUMARIO_IMPRESSO = /^(sum[áa]rio|[íi]ndice|conte[úu]do|contents|table of contents)$/i;

const palavras = (s: string) => s.split(/\s+/).filter(Boolean).length;

function montarBlocos(
  pecas: Peca[],
  medidas: (p: PaginaLida) => Medidas,
  vocab: Set<string>,
) {
  type Provisorio = Bloco & { tamanho?: number; doTamanho?: boolean };
  const blocos: Provisorio[] = [];
  let capitular: string | null = null;

  // O vão típico entre um parágrafo e outro, em entrelinhas.
  const vaos = pecas
    .filter((p): p is Extract<Peca, { tipo: "grupo" }> => p.tipo === "grupo")
    .map((p) => p.grupo.antes)
    .filter((v) => Number.isFinite(v) && v > 1.35);
  const vaoDeParagrafo = percentil(vaos, 0.5) ?? 1.6;

  for (const peca of pecas) {
    if (peca.tipo === "figura") {
      blocos.push({
        tipo: "figura",
        arquivo: peca.figura.arquivo,
        largura: peca.figura.largura,
        pagina: peca.pagina,
      });
      continue;
    }
    if (peca.tipo === "nota") {
      const trechos: Trecho[] = [];
      for (const l of peca.linhas) emendar(trechos, l.trechos, vocab);
      blocos.push({ tipo: "paragrafo", estilo: "nota", trechos, pagina: peca.pagina });
      continue;
    }

    const { linhas, antes } = peca.grupo;
    const primeira = linhas[0];
    const m = medidas(primeira.pagina);
    const trechos: Trecho[] = [];
    for (const { linha } of linhas) emendar(trechos, linha.trechos, vocab);
    const plano = textoDe({ trechos }).trim();
    const pagina = primeira.pagina.numero;
    const tamanho = primeira.linha.tamanho;
    if (!plano) continue;

    // Letra capitular: a primeira letra do capítulo, enorme, sozinha.
    if (linhas.length === 1 && /^\p{L}$/u.test(plano) && tamanho >= m.corpo * 1.8) {
      capitular = plano;
      continue;
    }
    if (capitular) {
      trechos[0].texto = capitular + trechos[0].texto;
      capitular = null;
    }

    const umaLinha = linhas.length === 1;
    const negrito = trechos.every((t) => t.negrito || !t.texto.trim());
    const margem = m.margem.get(pagina)!;
    const direita = m.direita.get(pagina)!;
    const recuo = primeira.linha.x - margem;
    const largura = primeira.linha.direita - primeira.linha.x;
    // Vão bem maior que o de um parágrafo para outro: começo de seção.
    const isolado = Number.isFinite(antes) && antes >= vaoDeParagrafo * 1.5;
    const pareceTitulo =
      umaLinha &&
      plano.length <= 120 &&
      !/[.,;!…"”»'’]$/.test(plano) &&
      !/^[—–"“«']/.test(plano) &&
      /^[\p{Lu}\d]/u.test(plano) &&
      (!/[?:]$/.test(plano) || isolado) &&
      (negrito || palavras(plano) <= 7 || (isolado && palavras(plano) <= 14) || !!numeroDoTitulo(plano));

    if (CENA.test(plano)) {
      blocos.push({ tipo: "cena", pagina });
    } else if (ehTitulo(primeira.linha, m, primeira.pagina.ocr) && plano.length <= 200) {
      blocos.push({ tipo: "titulo", nivel: 1, trechos, pagina, tamanho, doTamanho: true });
    } else if (MARCADOR_LISTA.test(plano)) {
      trechos[0].texto = trechos[0].texto.replace(MARCADOR_LISTA, "");
      blocos.push({ tipo: "item", trechos, pagina });
    } else if (pareceTitulo) {
      blocos.push({ tipo: "titulo", nivel: 3, trechos, pagina });
    } else if (
      linhas.length >= 2 &&
      linhas.every(({ linha, pagina: pg }) => linha.x - medidas(pg).margem.get(pg.numero)! >= m.corpo * 1.2)
    ) {
      blocos.push({ tipo: "paragrafo", estilo: "citacao", trechos, pagina });
    } else if (
      umaLinha &&
      recuo > m.corpo * 3 &&
      largura < (direita - margem) * 0.6 &&
      Math.abs(recuo - (direita - primeira.linha.direita)) < m.corpo * 1.5
    ) {
      blocos.push({ tipo: "paragrafo", estilo: "centro", trechos, pagina });
    } else if (umaLinha && recuo >= (m.recuo ?? 0) + m.corpo) {
      // Linha recuada além do recuo de parágrafo: item de lista sem
      // marcador, ou citação de uma linha.
      blocos.push({ tipo: "paragrafo", estilo: "citacao", trechos, pagina });
    } else {
      blocos.push({ tipo: "paragrafo", trechos, pagina });
    }
  }

  // Nível dos títulos de letra grande: o maior tamanho é 1, o seguinte 2, o
  // resto 3.
  const tamanhos = [
    ...new Set(blocos.filter((b) => b.doTamanho).map((b) => Math.round(b.tamanho! * 2) / 2)),
  ].sort((a, b) => b - a);
  for (const b of blocos) {
    if (b.tipo === "titulo" && b.doTamanho) {
      const posicao = tamanhos.indexOf(Math.round(b.tamanho! * 2) / 2);
      b.nivel = posicao === 0 ? 1 : posicao === 1 ? 2 : 3;
    }
  }

  // O sumário impresso sai: o livro fluido tem o dele, que leva ao capítulo.
  // Vai do título "Sumário" até o próximo título do mesmo tamanho ou maior,
  // ou até um parágrafo de verdade.
  const limpos: Provisorio[] = [];
  for (let i = 0; i < blocos.length; i++) {
    const b = blocos[i];
    const plano = "trechos" in b ? textoDe(b).trim() : "";
    if (!(b.tipo === "titulo" || b.tipo === "paragrafo") || !SUMARIO_IMPRESSO.test(plano)) {
      limpos.push(b);
      continue;
    }
    const nivel = b.tipo === "titulo" && b.doTamanho ? b.nivel : 4;
    let j = i + 1;
    while (j < blocos.length) {
      const c = blocos[j];
      const t = "trechos" in c ? textoDe(c).trim() : "";
      if (c.pagina > b.pagina + 8) break;
      if (c.tipo === "titulo" && c.doTamanho && c.nivel <= nivel) break;
      if (c.tipo === "paragrafo" && t.length > 160) break;
      if (c.tipo === "figura") break;
      j++;
    }
    i = j - 1;
  }

  return limpos.map((b) => {
    const bloco = { ...b };
    delete bloco.tamanho;
    delete bloco.doTamanho;
    return bloco as Bloco;
  });
}

/* ---------------- capítulos ---------------- */

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();

function parecidos(a: string, b: string) {
  const na = normalizar(a);
  const nb = normalizar(b);
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  const pa = new Set(na.split(" "));
  const pb = nb.split(" ");
  const comuns = pb.filter((w) => pa.has(w)).length;
  return comuns / Math.min(pa.size, pb.length) >= 0.6;
}

/// Onde começa, nos blocos, uma entrada do sumário do PDF: o título parecido
/// naquela página (ou na seguinte); senão, o primeiro bloco que começa nela.
/// Títulos colados antes dele na mesma página ("Capítulo 1" em cima de "A
/// síndrome") vêm junto.
function acharInicio(blocos: Bloco[], item: ItemSumario, depoisDe: number) {
  let achado = -1;
  for (let i = depoisDe + 1; i < blocos.length; i++) {
    const b = blocos[i];
    if (b.pagina > item.pagina + 1) break;
    if (b.pagina >= item.pagina && b.tipo === "titulo" && parecidos(textoDe(b), item.titulo)) {
      achado = i;
      break;
    }
  }
  if (achado < 0) {
    achado = blocos.findIndex((b, i) => i > depoisDe && b.pagina >= item.pagina);
    if (achado < 0) return -1;
  }
  while (
    achado - 1 > depoisDe &&
    blocos[achado - 1].tipo === "titulo" &&
    blocos[achado - 1].pagina === blocos[achado].pagina
  ) {
    achado--;
  }
  return achado;
}

type Inicio = { bloco: number; titulo: string; secoes: { titulo: string; bloco: number }[] };

function capitulosDoSumario(blocos: Bloco[], sumario: ItemSumario[]) {
  const inicios: Inicio[] = [];
  let ultimo = -1;
  for (const item of sumario) {
    const i = acharInicio(blocos, item, item.nivel === 0 ? ultimo : Math.max(ultimo - 1, -1));
    if (i < 0) continue;
    if (item.nivel === 0) {
      if (i <= ultimo) continue;
      inicios.push({ bloco: i, titulo: item.titulo, secoes: [] });
      ultimo = i;
    } else if (inicios.length && i >= ultimo) {
      inicios.at(-1)!.secoes.push({ titulo: item.titulo, bloco: i });
    }
  }
  return inicios;
}

/// Sem sumário no PDF, os capítulos saem dos títulos achados no texto:
/// "Capítulo 1", "Capítulo 2" (ou "I", "II", ou "Parte Um") em sequência,
/// mais os títulos do mesmo nível ou acima deles (Introdução, Epílogo). Sem
/// numeração, o maior nível de título que aparece mais de uma vez.
function capitulosDosTitulos(blocos: Bloco[]) {
  // Título que se repete três vezes ou mais é cabeçalho corrido que escapou
  // da limpeza: não abre capítulo.
  const vezes = new Map<string, number>();
  for (const b of blocos) {
    if (b.tipo === "titulo") {
      const n = normalizar(textoDe(b));
      vezes.set(n, (vezes.get(n) ?? 0) + 1);
    }
  }
  for (const b of blocos) {
    if (b.tipo === "titulo" && (vezes.get(normalizar(textoDe(b))) ?? 0) >= 3) b.nivel = 3;
  }

  const numerados: number[] = [];
  const ultimos = new Map<string, number>();
  blocos.forEach((b, i) => {
    if (b.tipo !== "titulo" && b.tipo !== "paragrafo") return;
    const texto = textoDe(b).trim();
    if (texto.length > 90) return;
    const t = numeroDoTitulo(texto);
    if (!t) return;
    const tipo = t.romano ? "romano" : /^part/i.test(texto) ? "parte" : "capitulo";
    const ultimo = ultimos.get(tipo) ?? 0;
    if (t.numero === ultimo + 1 || (ultimo > 0 && t.numero === ultimo + 2)) {
      // Pulou um numeral romano: o OCR leu o "III" sozinho na linha como
      // "m" ou "lll". O rabisco curto entre os dois é ele.
      if (t.romano && t.numero === ultimo + 2) {
        const desde = numerados.at(-1) ?? 0;
        for (let j = desde + 1; j < i; j++) {
          const c = blocos[j];
          if ((c.tipo === "titulo" || c.tipo === "paragrafo") && /^[IVXLCilm1|[\]]{1,4}$/.test(textoDe(c).trim())) {
            blocos[j] = { tipo: "titulo", nivel: 1, trechos: [{ texto: paraRomano(ultimo + 1) }], pagina: c.pagina };
            numerados.push(j);
            break;
          }
        }
      }
      numerados.push(i);
      ultimos.set(tipo, t.numero);
    }
  });

  let inicios: number[] = [];
  if (numerados.filter((i) => !/^part/i.test(textoDe(blocos[i] as { trechos: Trecho[] }).trim())).length >= 2) {
    const niveis = numerados.map((i) => (blocos[i].tipo === "titulo" ? (blocos[i] as { nivel: number }).nivel : 3));
    const teto = Math.min(...niveis);
    // O título numerado que abre capítulo vira título de capítulo (h1),
    // mesmo achado como linha solta ou subtítulo.
    for (const i of numerados) {
      const b = blocos[i];
      if (b.tipo === "paragrafo") blocos[i] = { tipo: "titulo", nivel: 1, trechos: b.trechos, pagina: b.pagina };
      else if (b.tipo === "titulo" && b.nivel === 3) b.nivel = 1;
    }
    const doNivel = blocos
      .map((b, i) => (b.tipo === "titulo" && b.nivel <= teto && teto < 3 ? i : -1))
      .filter((i) => i >= 0);
    inicios = [...new Set([...numerados, ...doNivel])].sort((a, b) => a - b);
  } else {
    for (const nivel of [1, 2] as const) {
      const doNivel = blocos
        .map((b, i) => (b.tipo === "titulo" && b.nivel === nivel ? i : -1))
        .filter((i) => i >= 0);
      if (doNivel.length >= 2) {
        inicios = doNivel;
        break;
      }
    }
  }

  // Título logo depois de outro título (capítulo e nome do capítulo) não
  // abre outro capítulo: vai junto com o de cima.
  inicios = inicios.filter((i, k) => !(k > 0 && inicios[k - 1] === i - 1));
  return inicios.map((i): Inicio => ({ bloco: i, titulo: tituloComposto(blocos, i), secoes: [] }));
}

/// "Capítulo 1" seguido de "A síndrome do cara legal" vira um título só no
/// sumário. Só quando o primeiro é só o rótulo — "Capítulo 3: Chaves Sutis"
/// já tem nome e não leva o título da primeira seção.
function tituloComposto(blocos: Bloco[], i: number) {
  const b = blocos[i];
  const titulo = "trechos" in b ? textoDe(b).trim() : "";
  const seguinte = blocos[i + 1];
  const soRotulo =
    /^(cap[íi]tulo|chapter|parte|part|livro|book)\s+[\p{L}\d]+[.:]?$/iu.test(titulo) ||
    /^[IVXLC]+\.?$/.test(titulo);
  if (soRotulo && seguinte?.tipo === "titulo" && seguinte.pagina === b.pagina) {
    const sub = textoDe(seguinte).trim();
    if (sub.length <= 90) return `${titulo.replace(/[.:]$/, "")}: ${sub}`;
  }
  return titulo;
}

export function montarLivro(paginas: PaginaLida[], sumario: ItemSumario[]): Capitulo[] {
  const doPdf = paginas.filter((p) => !p.ocr && p.linhas.length);
  const doOcr = paginas.filter((p) => p.ocr && p.linhas.length);
  const mPdf = doPdf.length ? medir(doPdf) : null;
  const mOcr = doOcr.length ? medir(doOcr) : null;
  const medidas = (p: PaginaLida) => (p.ocr ? (mOcr ?? mPdf)! : (mPdf ?? mOcr)!);
  if (!mPdf && !mOcr) return [];

  tirarBordas(paginas, medidas);
  const vocab = vocabulario(paginas);
  const blocos = montarBlocos(agrupar(paginas, medidas), medidas, vocab);
  if (!blocos.length) return [];

  const sumarioUtil = sumario.filter((s) => s.nivel === 0).length >= 2 ? sumario : [];
  let inicios = sumarioUtil.length ? capitulosDoSumario(blocos, sumarioUtil) : [];
  if (inicios.length < 2) inicios = capitulosDosTitulos(blocos);

  const capitulos: Capitulo[] = [];
  const fatia = (de: number, ate: number, titulo: string, secoes: { titulo: string; bloco: number }[]) => {
    const parte = blocos.slice(de, ate);
    capitulos.push({
      titulo,
      blocos: parte.filter((b) => !(b.tipo === "paragrafo" && b.estilo === "nota")),
      notas: parte.filter((b) => b.tipo === "paragrafo" && b.estilo === "nota"),
      // O índice da seção passa a contar sem as notas tiradas antes dela.
      secoes: secoes.map((s) => ({
        titulo: s.titulo,
        bloco:
          s.bloco -
          de -
          parte.slice(0, s.bloco - de).filter((b) => b.tipo === "paragrafo" && b.estilo === "nota").length,
      })),
    });
  };

  if (!inicios.length) {
    fatia(0, blocos.length, "", []);
    return capitulos;
  }
  // O que vem antes do primeiro capítulo (dedicatória, prefácio,
  // introdução) se divide nos títulos grandes que tiver.
  if (inicios[0].bloco > 0) {
    const cortes = [0];
    blocos.slice(0, inicios[0].bloco).forEach((b, i) => {
      if (i > 0 && b.tipo === "titulo" && b.nivel === 1 && blocos[i - 1].tipo !== "titulo") cortes.push(i);
    });
    // Pedaço pequeno sem título no começo (um aviso, uma linha solta) vai
    // junto com o seguinte.
    if (cortes.length > 1 && cortes[1] < 3 && !blocos.slice(0, cortes[1]).some((b) => b.tipo === "titulo")) {
      cortes.splice(1, 1);
    }
    cortes.forEach((de, k) => {
      const ate = cortes[k + 1] ?? inicios[0].bloco;
      const titulo = blocos.slice(de, Math.min(ate, de + 6)).find((b) => b.tipo === "titulo");
      fatia(de, ate, titulo ? textoDe(titulo).trim() : "Início", []);
    });
  }
  inicios.forEach((c, k) => {
    fatia(c.bloco, inicios[k + 1]?.bloco ?? blocos.length, c.titulo, c.secoes);
  });
  return capitulos;
}
