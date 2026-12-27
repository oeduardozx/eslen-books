/// O pedido à IA para escrever um artigo da aba Artigos, e a leitura da
/// resposta. Sem nenhum import: este arquivo roda também fora do Next, no
/// processo à parte que escreve os artigos (`scripts/escrever-artigos.mjs`).

/// Onde vai a categoria: a IA escolhe (entre as que existem, ou cria uma),
/// ou já veio escolhida (`null` = sem categoria).
export type EscolhaCategoria = { ia: true } | { ia: false; id: string | null };

export type Pedido =
  | { tipo: "texto"; texto: string }
  | {
      tipo: "youtube";
      videoId: string;
      titulo: string;
      canal: string | null;
      duracao: number | null;
      descricao: string;
      transcricao: string;
    };

/// Um artigo esperando na fila: o arquivo `<id>.json` da pasta da fila.
export type Trabalho = { id: string; pedido: Pedido; categoria: EscolhaCategoria };

export function tempo(segundos: number) {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const FORMA = `Forma do artigo (Markdown):
- Não repita o título no corpo, e não use "# ".
- Comece com um destaque de resumo, assim:
  > [!resumo] Em poucas palavras
  > - primeira ideia
  > - segunda ideia
  com 3 a 5 tópicos curtos com as ideias principais.
- Depois, seções "## " com títulos que digam a ideia da seção — nada de "Introdução", "Parte 2", "Conclusão". Em texto longo, "### " para subseções.
- Parágrafos curtos, de 2 a 5 frases. Lista quando o autor enumera; lista numerada para passos.
- **Negrito** só nos termos e ideias-chave, poucos por seção.
- Em cada seção, grife com ==assim== a frase mais importante — no máximo uma por seção.
- Frase marcante do autor em citação "> " — traduzida também, se o original não for português.
- Quando ajudar a entender, destaques no formato:
  > [!definicao] Nome do conceito
  > o que ele quer dizer
  Tipos: definicao (conceito explicado), exemplo (caso concreto), dica (conselho prático), atencao (cuidado, erro comum), pergunta (dúvida em aberto). No máximo um por seção.
- Tabela só se o conteúdo for tabela de verdade. Nada de bloco de código em volta da resposta.

Responda começando por este cabeçalho, e logo depois o artigo:
---
titulo: título em português que diga a ideia central, em até 12 palavras (não copie título caça-clique)
resumo: uma frase de até 25 palavras dizendo do que o artigo trata
categoria: NOME
idioma: código do idioma em que o original está (pt, en, es…)
---`;

export const SISTEMA_VIDEO = `Você escreve um artigo a partir da transcrição de um vídeo. Quem lê não vai ver o vídeo: o artigo tem de ficar de pé sozinho, como um texto escrito sobre o assunto — explicando as ideias, não contando o que foi dito no vídeo.

Sem rastro do vídeo:
- Nunca fale do vídeo, do canal, da palestra, da gravação ou do público: nada de "neste vídeo", "o apresentador explica", "ele abre a fala contando", "como ele diz", "no fim da palestra", minutos ou momentos. Escreva direto sobre o assunto.
- Pessoas e histórias podem aparecer (a história de alguém é conteúdo); o formato de vídeo, não.

O que entra e o que sai:
- Entra tudo o que tem substância: ideias, argumentos, explicações, exemplos, histórias que ilustram uma ideia, dados e números. Nada disso se perde.
- Sai o que não acrescenta: conversa fiada, piadas soltas, cumprimentos, agradecimentos, patrocínio, pedido de like e inscrição, digressões, repetições, perguntas para a plateia, "voltando ao assunto".
- O tamanho vem do conteúdo, não da duração: não resuma o que tem substância nem encha com o que não tem.
- Organize pela lógica das ideias — o que é, por que, como, o que fazer —, mesmo que a fala tenha ido e voltado.
- Não opine e não invente nada que não foi dito.
- A legenda automática erra palavras: corrija pelo contexto, principalmente nomes próprios e termos técnicos.
- Se não está em português, traduza tudo para o português do Brasil, natural e fluente, nunca literal. Termo técnico consagrado em inglês pode ficar, explicado na primeira vez.

${FORMA}`;

export const SISTEMA_TEXTO = `Você transforma um texto colado num artigo bonito de ler, como numa boa revista.

Fidelidade:
- O conteúdo é do autor: todas as ideias, argumentos, dados e exemplos ficam. Não resuma, não opine, não invente.
- Tire o que é sujeira de cópia: menus, "leia também", botões de compartilhar, anúncios, rodapés, número de página solto, palavra quebrada no fim da linha.
- Corrija erro óbvio de digitação e de quebra de linha.
- Se o texto não está em português, traduza tudo para o português do Brasil, natural e fluente, nunca literal.
- Se o texto já tiver títulos e estrutura boa, aproveite; se for um bloco corrido, organize.

${FORMA}`;

/// O pedido inteiro. `categorias` são os nomes das que existem, quando a IA
/// escolhe; `null` quando a categoria já veio escolhida.
export function montarPrompt(pedido: Pedido, categorias: string[] | null) {
  const sobreCategoria =
    categorias === null
      ? "Categoria: responda só um traço (-)."
      : `Categoria: ${
          categorias.length
            ? `escolha uma destas se alguma servir — ${categorias.join(", ")}. Se nenhuma servir, crie uma nova`
            : "crie uma"
        }, ampla e curta (1 ou 2 palavras, em português, como "Filosofia", "Negócios", "Saúde").`;

  if (pedido.tipo === "texto") {
    return [sobreCategoria, `Texto:\n"""\n${pedido.texto}\n"""`, "Escreva o artigo."].join("\n\n");
  }
  // A transcrição guarda o tempo de cada trecho ("[12:34] …"); para escrever
  // o artigo ele só atrapalha.
  const fala = pedido.transcricao.replace(/^\[\d{1,2}(?::\d{2}){1,2}\] /gm, "");
  return [
    `Título do vídeo (só para contexto): ${pedido.titulo}`,
    pedido.canal ? `Canal (só para contexto): ${pedido.canal}` : "",
    pedido.descricao.trim()
      ? `Descrição do vídeo (pode trazer nomes escritos certo):\n"""\n${pedido.descricao.trim().slice(0, 2500)}\n"""`
      : "",
    sobreCategoria,
    `Transcrição:\n"""\n${fala}\n"""`,
    "Escreva o artigo.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const sistemaDo = (pedido: Pedido) =>
  pedido.tipo === "youtube" ? SISTEMA_VIDEO : SISTEMA_TEXTO;

/// Cabeçalho "---" da resposta da IA e o corpo depois dele. Enquanto o
/// cabeçalho não fechou, não há corpo ainda.
export function separar(texto: string) {
  const limpo = texto.replace(/^\s*```[a-z]*\s*\n/i, "");
  const m = /^\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(limpo);
  const campos: Record<string, string> = {};
  if (!m) return { campos, corpo: /^\s*-{1,3}\s*$|^\s*---/.test(limpo) ? "" : limpo };
  for (const linha of m[1].split("\n")) {
    const i = linha.indexOf(":");
    if (i > 0) campos[linha.slice(0, i).trim().toLowerCase()] = linha.slice(i + 1).trim();
  }
  return { campos, corpo: limpo.slice(m[0].length) };
}

/// Linha que é só um momento do vídeo ("▶ 12:34", com ou sem link) sai: o
/// artigo não fala do vídeo.
function semMomentos(markdown: string) {
  return markdown
    .replace(/^[ \t]*\[?▶️?\s*\d{1,2}(?::\d{2}){1,2}\]?(?:\([^)]*\))?[ \t]*\n?/gm, "")
    .replace(/\n{3,}/g, "\n\n");
}

const semAspas = (s: string) => s.replace(/^["'“]+|["'”]+$/g, "").trim();

/// O artigo pronto, lido da resposta inteira.
export function finalizar(resposta: string, pedido: Pedido) {
  const { campos, corpo } = separar(resposta);
  let conteudo = corpo
    .replace(/\n```\s*$/, "")
    // Título repetido no corpo, apesar do pedido.
    .replace(/^\s*#\s+[^\n]+\n+/, "")
    .trim();
  if (!conteudo) throw new Error("A IA devolveu o artigo vazio.");
  if (pedido.tipo === "youtube") conteudo = semMomentos(conteudo);

  const idioma = campos.idioma?.toLowerCase().split(/[-_\s]/)[0];
  const categoria = semAspas(campos.categoria ?? "");
  return {
    conteudo,
    titulo: campos.titulo ? semAspas(campos.titulo).slice(0, 200) : null,
    resumo: campos.resumo ? semAspas(campos.resumo).slice(0, 400) : null,
    idiomaOriginal: idioma && idioma !== "pt" && /^[a-z]{2,3}$/.test(idioma) ? idioma : null,
    categoria: categoria && !/^(nenhuma|sem categoria|-+)$/i.test(categoria) ? categoria : null,
  };
}

/// Para achar categoria igual sem ligar para acento e maiúscula.
export const chaveCategoria = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLocaleLowerCase("pt-BR");
