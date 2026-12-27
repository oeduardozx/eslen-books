import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Bloco, Capitulo, Trecho } from "./fluido-montar";
import { gerar } from "./parceiro";
import { STORAGE_DIR } from "./storage";

/// O português do e-book revisto pela IA: PDF escaneado sai do OCR com
/// letra trocada ("réspeito", "6 que" no lugar de "o que"), vírgula lida no
/// lugar de ponto, palavra colada. A IA corrige só isso, bloco por bloco, sem
/// mexer no estilo nem na estrutura (cada parágrafo volta parágrafo).
///
/// As correções ficam num arquivo por PDF, pela chave do texto original de
/// cada bloco: "refazer" o e-book reaplica sem chamar a IA de novo, e um
/// pedido que parou no meio continua de onde estava.

const SISTEMA = `Você revisa o texto de um livro em português que foi digitalizado: o reconhecimento de texto (OCR) deixou erros. Recebe trechos numerados, um por linha ("[12] texto"), e devolve só os que precisam de correção.

O que corrigir — só o que veio errado da transcrição:
- letra trocada ou confundida (rn/m, l/I/1, o/0, c/e, cl/d), acento que sobra ou falta ("réspeito" → "respeito", "aindá" → "ainda"), palavra partida ou colada, número no lugar de letra ("6 que" → "o que", "608 autores" → "os autores"), letra ou sinal solto que não é do texto;
- pontuação lida errada — como vírgula no lugar de ponto, que deixa maiúscula no meio da frase ("ouvintes, Pois que" → "ouvintes. Pois que");
- erro de concordância ou de grafia que claramente é da transcrição.

O que não fazer:
- Não reescreva, não resuma, não melhore o estilo, não troque palavra que está certa. A voz do autor, as escolhas dele, termos técnicos, nomes, citações e grafias antigas ficam como estão.
- Não junte nem divida trechos: cada [n] volta inteiro, do começo ao fim, já corrigido.
- Se não der para saber o que estava escrito, deixe o trecho como está.
- Mantenha as marcas <i>, <b> e <sup> no lugar delas.

Resposta: só as linhas corrigidas, cada uma começando com o seu [n], sem comentário nenhum. Se nada precisar de correção, responda apenas: —`;

/// Tamanho de cada pedido à IA, em caracteres do original.
const LIMITE = 7000;
/// Pedidos ao mesmo tempo.
const PARALELOS = 2;

/// Chave do texto original → texto corrigido (null: a IA leu e não mudou).
type Correcoes = Record<string, string | null>;

const arquivo = (pdfId: string) => path.join(STORAGE_DIR, "fluido-correcoes", `${pdfId}.json`);

export async function lerCorrecoes(pdfId: string): Promise<Correcoes | null> {
  try {
    return JSON.parse(await readFile(arquivo(pdfId), "utf8")) as Correcoes;
  } catch {
    return null;
  }
}

async function gravar(pdfId: string, correcoes: Correcoes) {
  await mkdir(path.dirname(arquivo(pdfId)), { recursive: true });
  await writeFile(arquivo(pdfId), JSON.stringify(correcoes));
}

/// O bloco em texto, com itálico, negrito e sobrescrito em marcas que a IA
/// devolve no lugar.
function marcar(trechos: Trecho[]) {
  return trechos
    .map((t) => {
      let s = t.texto;
      if (!s) return "";
      if (t.sobrescrito) s = `<sup>${s}</sup>`;
      if (t.italico) s = `<i>${s}</i>`;
      if (t.negrito) s = `<b>${s}</b>`;
      return s;
    })
    .join("");
}

/// O caminho de volta. Marca que não fecha: null (a correção não vale).
function desmarcar(texto: string): Trecho[] | null {
  const trechos: Trecho[] = [];
  const abertas = { i: 0, b: 0, sup: 0 };
  let desde = 0;
  const empurrar = (s: string) => {
    if (!s) return;
    trechos.push({
      texto: s,
      ...(abertas.i > 0 && { italico: true }),
      ...(abertas.b > 0 && { negrito: true }),
      ...(abertas.sup > 0 && { sobrescrito: true }),
    });
  };
  for (const m of texto.matchAll(/<(\/?)(i|b|sup)>/g)) {
    empurrar(texto.slice(desde, m.index));
    const marca = m[2] as keyof typeof abertas;
    abertas[marca] += m[1] ? -1 : 1;
    if (abertas[marca] < 0) return null;
    desde = m.index + m[0].length;
  }
  empurrar(texto.slice(desde));
  return abertas.i || abertas.b || abertas.sup ? null : trechos;
}

const chave = (marcado: string) => createHash("sha1").update(marcado).digest("base64url").slice(0, 16);

type ComTexto = Extract<Bloco, { trechos: Trecho[] }>;

function blocosDoLivro(capitulos: Capitulo[]) {
  return capitulos.flatMap((c) => [...c.blocos, ...c.notas]).filter((b): b is ComTexto => "trechos" in b);
}

/// Correção que mexe demais no tamanho não é de OCR: é a IA reescrevendo.
function plausivel(original: string, corrigido: string) {
  return Math.abs(corrigido.length - original.length) <= Math.max(12, original.length * 0.2);
}

/// Manda à IA os blocos que ela ainda não leu, em pedaços, gravando o
/// arquivo a cada pedaço. Erro (sem login, limite do plano) para o trabalho;
/// o que já foi corrigido fica.
export async function corrigirLivro(
  pdfId: string,
  capitulos: Capitulo[],
  aoAvancar: (feitos: number, total: number) => void,
) {
  const correcoes = (await lerCorrecoes(pdfId)) ?? {};
  const faltam = new Map<string, string>();
  for (const b of blocosDoLivro(capitulos)) {
    const marcado = marcar(b.trechos);
    const k = chave(marcado);
    if (marcado.trim() && !(k in correcoes)) faltam.set(k, marcado);
  }

  const pedacos: [string, string][][] = [];
  let tamanho = Infinity;
  for (const par of faltam) {
    if (tamanho + par[1].length > LIMITE) {
      pedacos.push([]);
      tamanho = 0;
    }
    pedacos.at(-1)!.push(par);
    tamanho += par[1].length;
  }

  let feitos = 0;
  aoAvancar(0, pedacos.length);
  let proximo = 0;
  let erro: unknown = null;
  // Uma gravação por vez: duas no mesmo arquivo podem se atropelar.
  let gravacao = Promise.resolve();
  const trabalhar = async () => {
    while (!erro && proximo < pedacos.length) {
      const pedaco = pedacos[proximo++];
      let resposta: Map<number, string>;
      try {
        resposta = await pedir(pedaco.map(([, texto], i) => `[${i + 1}] ${texto}`).join("\n"));
      } catch (e) {
        erro ??= e;
        return;
      }
      pedaco.forEach(([k, original], i) => {
        const novo = resposta.get(i + 1);
        correcoes[k] = novo && novo !== original && plausivel(original, novo) && desmarcar(novo) ? novo : null;
      });
      gravacao = gravacao.then(() => gravar(pdfId, correcoes));
      await gravacao;
      aoAvancar(++feitos, pedacos.length);
    }
  };
  await Promise.all(Array.from({ length: PARALELOS }, trabalhar));
  if (erro) throw erro;
}

async function pedir(trechos: string): Promise<Map<number, string>> {
  for (let tentativa = 1; ; tentativa++) {
    const r = await gerar(trechos, SISTEMA, { esforco: "low", modelo: "sonnet" });
    if (!r.erro) return lerResposta(r.texto);
    if (tentativa >= 2 || /login|limite|não achei|recusou/i.test(r.erro)) throw new Error(r.erro);
  }
}

/// "[n] texto" por linha. Linha sem número continua a de cima (a IA às
/// vezes quebra um parágrafo longo).
function lerResposta(texto: string) {
  const linhas = new Map<number, string>();
  let atual = 0;
  for (const linha of texto.split("\n")) {
    const m = /^\s*\[(\d+)\]\s?(.*)$/.exec(linha);
    if (m) {
      atual = Number(m[1]);
      linhas.set(atual, m[2].trim());
    } else if (atual && linha.trim()) {
      linhas.set(atual, `${linhas.get(atual)} ${linha.trim()}`);
    }
  }
  return linhas;
}

/// Põe as correções guardadas nos blocos — e nos títulos dos capítulos e
/// seções, que o sumário do e-book usa.
export function aplicarCorrecoes(capitulos: Capitulo[], correcoes: Correcoes) {
  const titulos = new Map<string, string>();
  for (const b of blocosDoLivro(capitulos)) {
    const novo = correcoes[chave(marcar(b.trechos))];
    const trechos = novo ? desmarcar(novo) : null;
    if (!trechos) continue;
    if (b.tipo === "titulo") {
      titulos.set(b.trechos.map((t) => t.texto).join("").trim(), trechos.map((t) => t.texto).join("").trim());
    }
    b.trechos = trechos;
  }
  for (const c of capitulos) {
    c.titulo = titulos.get(c.titulo.trim()) ?? c.titulo;
    for (const s of c.secoes) s.titulo = titulos.get(s.titulo.trim()) ?? s.titulo;
  }
}
