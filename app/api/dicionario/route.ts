import { NextResponse } from "next/server";

/// Definição rápida de uma palavra, vinda do Wikcionário: pt.wiktionary para
/// livros em português, a API REST do en.wiktionary para livros em inglês.
///
/// Passa pelo servidor por dois motivos: o Wikcionário pede um User-Agent
/// que identifique o app, e assim o leitor recebe um formato só — classe
/// gramatical e uma lista curta de sentidos — seja qual for a origem.

type Sentido = { classe: string; definicoes: string[] };

const AGENTE = "EslenBooks/0.1 (biblioteca pessoal; leitura local)";

/// Seções do verbete que não são classe gramatical.
const NAO_E_CLASSE =
  /^(etimologia|pronúncia|tradução|sinônimos|antônimos|ver também|expressões|referências|anagramas|conjugação|fraseologia|descendentes|parônimos|hiperônimos|hipônimos|cognatos)/i;
const MAX_POR_CLASSE = 4;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const palavra = (url.searchParams.get("palavra") ?? "")
    .trim()
    .replace(/^[^\p{L}]+|[^\p{L}-]+$/gu, "");
  const lingua = url.searchParams.get("lingua")?.startsWith("en") ? "en" : "pt";

  if (!palavra || palavra.length > 60 || /\s/.test(palavra)) {
    return NextResponse.json({ erro: "Palavra inválida." }, { status: 400 });
  }

  const tentativas = [...new Set([palavra, palavra.toLowerCase()])];
  try {
    for (const alvo of tentativas) {
      const sentidos =
        lingua === "en" ? await buscarIngles(alvo) : await buscarPortugues(alvo);
      if (sentidos.length > 0) {
        return NextResponse.json({
          palavra: alvo,
          lingua,
          sentidos,
          fonte: `https://${lingua}.wiktionary.org/wiki/${encodeURIComponent(alvo)}`,
        });
      }
    }
  } catch {
    return NextResponse.json(
      { erro: "O dicionário não respondeu. Tente de novo." },
      { status: 502 },
    );
  }

  return NextResponse.json({ palavra, lingua, sentidos: [] }, { status: 404 });
}

async function buscarPortugues(palavra: string): Promise<Sentido[]> {
  const resposta = await fetch(
    `https://pt.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(
      palavra,
    )}&prop=wikitext&format=json&formatversion=2&redirects=1`,
    { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(8000) },
  );
  if (!resposta.ok) return [];
  const json = (await resposta.json()) as { parse?: { wikitext?: string } };
  const texto = json.parse?.wikitext;
  if (!texto) return [];

  // Só a seção do português; o verbete traz outras línguas depois.
  const inicio = texto.indexOf("={{-pt-}}=");
  if (inicio === -1) return [];
  const resto = texto.slice(inicio + 10);
  const fim = resto.search(/\n=\{\{-[a-z-]+-\}\}=/);
  const secao = fim === -1 ? resto : resto.slice(0, fim);

  const sentidos: Sentido[] = [];
  let classe = "";
  for (const linha of secao.split("\n")) {
    const cabecalho = linha.match(/^==+\s*(.+?)\s*==+$/);
    if (cabecalho) {
      // A classe vem em texto ("Substantivo") ou em modelo ("{{Adjetivo|pt}}").
      const modelo = cabecalho[1].match(/^\{\{([^|}]+)/);
      classe = modelo ? modelo[1].trim() : limparWiki(cabecalho[1]);
      continue;
    }
    // "#" é um sentido; "#:" e "#*" são exemplos e citações.
    if (!/^#(?![:*])/.test(linha) || !classe || NAO_E_CLASSE.test(classe)) {
      continue;
    }
    const definicao = limparWiki(linha.replace(/^#+\s*/, ""));
    if (!definicao) continue;

    let atual = sentidos.find((s) => s.classe === classe);
    if (!atual) {
      atual = { classe, definicoes: [] };
      sentidos.push(atual);
    }
    if (atual.definicoes.length < MAX_POR_CLASSE) atual.definicoes.push(definicao);
  }
  return sentidos.slice(0, 3);
}

/// Wikitexto para texto corrido: rótulos de escopo viram parênteses, links
/// viram a palavra, o resto dos modelos some.
function limparWiki(bruto: string) {
  return bruto
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>|<ref[^>]*\/>/g, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, "")
    .replace(/\{\{escopo2?\|(?:[a-z]{2,3}\|)?([^}|]+)[^}]*\}\}/gi, "($1)")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s;,.]+|[\s;,]+$/g, "")
    .trim();
}

async function buscarIngles(palavra: string): Promise<Sentido[]> {
  const resposta = await fetch(
    `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(
      palavra,
    )}`,
    { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(8000) },
  );
  if (!resposta.ok) return [];
  const json = (await resposta.json()) as Record<
    string,
    { partOfSpeech: string; definitions: { definition: string }[] }[]
  >;

  return (json.en ?? [])
    .map((entrada) => ({
      classe: entrada.partOfSpeech,
      definicoes: entrada.definitions
        .map((d) => limparWiki(d.definition))
        .filter(Boolean)
        .slice(0, MAX_POR_CLASSE),
    }))
    .filter((s) => s.definicoes.length > 0)
    .slice(0, 3);
}
