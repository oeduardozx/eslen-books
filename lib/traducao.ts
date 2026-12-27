/// O pedido à IA para traduzir um PDF da aba Traduzir, em pedaços, e a
/// costura das respostas. Sem nenhum import: este arquivo roda também fora do
/// Next, no processo à parte que traduz (`scripts/traduzir-pdfs.mjs`).

export const SISTEMA = `Você é tradutor profissional para o português do Brasil. Recebe o texto de algumas páginas — quase sempre em inglês — e devolve a tradução em Markdown.

Sua tarefa é só traduzir: não analise, não avalie, não resuma e não comente o conteúdo.

Como traduzir:
- Traduza tudo, na ordem, sem resumir, sem condensar, sem pular e sem comentar. Cada frase do original tem a sua tradução, e a resposta fica mais ou menos do tamanho do original. A resposta é só a tradução: nada de "Aqui está", nada de observação no fim.
- Português do Brasil natural, fiel ao sentido e ao tom do original. Termo técnico que no Brasil se usa em inglês pode ficar em inglês.
- Não traduza nomes próprios, URLs, e-mails, DOI, código e fórmulas. Referências bibliográficas ficam como estão.
- Se o texto já estiver em português, só arrume a formatação.

Como formatar:
- O texto vem quebrado como no PDF: junte as linhas do mesmo parágrafo e desfaça a hifenização de fim de linha.
- Recupere a estrutura: # só para o título do documento, ## para seções, ### para subseções; listas com - ou 1.; citações com >; tabela em Markdown quando der para reconstruir; **negrito** e *itálico* onde o original tem destaque.
- Tire o que é do layout e não do texto: cabeçalho e rodapé que se repetem, número de página, número de linha, marca-d'água.
- As marcas [página N] só mostram onde cada página começa. Não as reproduza. Parágrafo que continua na página seguinte é um parágrafo só: emende as duas partes.
- Figuras não vêm junto. Traduza a legenda ("Figura 2 — …") e siga; não descreva a imagem.
- Se o trecho começar no meio de uma frase, comece a tradução no mesmo ponto; se terminar no meio de uma frase, pare no mesmo ponto, sem completar.
- Se não houver texto nenhum para traduzir (página em branco, só imagem), responda apenas: —
- Não ponha a resposta dentro de bloco de código.`;

/// Linhas olhadas no alto e no pé de cada página.
const BORDA = 3;

/// A linha sem o que muda de página para página: "Vol. 12 · p. 4" e
/// "Vol. 12 · p. 5" são o mesmo rodapé.
export const assinatura = (linha: string) =>
  linha.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();

/// "4", "Page 4", "4 of 20", "- 4 -" — e o "xii" das páginas de abertura.
export function soNumeroDePagina(linha: string) {
  const l = linha.replace(/^[-–—\s]+|[-–—\s]+$/g, "");
  return (
    /^(p(á|a)g(ina|e)?\.?\s*)?\d+(\s*(de|of|\/)\s*\d+)?$/i.test(l) ||
    (l.length > 0 && /^x{0,3}(ix|iv|v?i{0,3})$/.test(l))
  );
}

/// Tira cabeçalho e rodapé que se repetem (nome da revista, título
/// corrido, número de página). A IA também recebe essa instrução, mas no
/// meio do texto nem sempre percebe a repetição — e aí o rodapé vira
/// parágrafo e corta a frase que atravessa a página.
export function tirarCabecalhos(textos: (string | null)[]): (string | null)[] {
  const paginas = textos.map((t) => (t === null ? null : t.split("\n")));
  const bordas = (linhas: string[]) => {
    const cheias = linhas.map((l, i) => [l, i] as const).filter(([l]) => l.trim());
    return [...cheias.slice(0, BORDA), ...cheias.slice(-BORDA)];
  };

  // Em quantas páginas cada linha de borda aparece.
  const vezes = new Map<string, number>();
  for (const linhas of paginas) {
    if (!linhas) continue;
    for (const a of new Set(bordas(linhas).map(([l]) => assinatura(l)))) {
      vezes.set(a, (vezes.get(a) ?? 0) + 1);
    }
  }
  // Numa revista, o título corrido alterna entre páginas pares e ímpares:
  // aparecer em três de cada dez páginas já basta.
  const comTexto = paginas.filter(Boolean).length;
  const minimo = Math.max(2, Math.ceil(comTexto * 0.3));

  return paginas.map((linhas) => {
    if (!linhas) return null;
    const fora = new Set(
      bordas(linhas)
        .filter(([l]) => soNumeroDePagina(l) || (vezes.get(assinatura(l)) ?? 0) >= minimo)
        .map(([, i]) => i),
    );
    return linhas
      .filter((_, i) => !fora.has(i))
      .join("\n")
      .trim();
  });
}

/// Um pedaço do PDF que vai de uma vez para a IA. Página sem texto que dê
/// para extrair (escaneada, ou de fonte embaralhada) vai sozinha, como foto.
export type Pedaco = { de: number; ate: number; imagem: boolean };

/// Uns 9 mil caracteres por pedaço: duas a quatro páginas de artigo. Cabe
/// folgado na resposta, e a IA ainda vê o bastante para reconhecer cabeçalho
/// e rodapé que se repetem.
const LIMITE = 9000;
const MAX_PAGINAS = 6;

/// Divide o PDF em pedaços. `textos[i]` é o texto da página i + 1, ou `null`
/// quando ela não tem texto legível.
export function planejar(textos: (string | null)[]): Pedaco[] {
  const pedacos: Pedaco[] = [];
  let atual: Pedaco | null = null;
  let tamanho = 0;
  textos.forEach((texto, i) => {
    const n = i + 1;
    if (texto === null) {
      pedacos.push({ de: n, ate: n, imagem: true });
      atual = null;
      return;
    }
    if (atual && tamanho + texto.length <= LIMITE && n - atual.de < MAX_PAGINAS) {
      atual.ate = n;
      tamanho += texto.length;
    } else {
      atual = { de: n, ate: n, imagem: false };
      tamanho = texto.length;
      pedacos.push(atual);
    }
  });
  return pedacos;
}

/// O pedido de um pedaço. Só as páginas: o nome do arquivo não vai junto
/// (é da pessoa, e a IA não precisa dele para traduzir).
export function pedidoDoPedaco(pedaco: Pedaco, textos: (string | null)[], total: number) {
  const onde =
    pedaco.de === pedaco.ate
      ? `Página ${pedaco.de} de ${total}`
      : `Páginas ${pedaco.de} a ${pedaco.ate} de ${total}`;
  const posicao =
    pedaco.de === 1
      ? "É o começo do documento."
      : "É a continuação do documento: não repita o título dele.";

  if (pedaco.imagem) {
    return `${onde}, como imagem: o texto dessa página não pôde ser extraído. Leia o texto da imagem e traduza. ${posicao}`;
  }
  const corpo = textos
    .slice(pedaco.de - 1, pedaco.ate)
    .map((texto, i) => `[página ${pedaco.de + i}]\n${texto ?? ""}`)
    .join("\n\n");
  return `${onde}. ${posicao}\n\n<texto>\n${corpo}\n</texto>`;
}

/// Letras de um texto, sem marcação nem espaço: o tamanho que conta.
export const letras = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/// A tradução tem o tamanho do original? Do inglês para o português o texto
/// cresce um pouco; abaixo de 60% é tradução que encurtou, pulou ou resumiu.
export function completa(original: string, traducao: string) {
  const antes = letras(original);
  return antes < 200 || letras(traducao) >= antes * 0.6;
}

/// Vai junto do pedido quando a primeira tradução voltou curta.
export const REFORCO =
  "A tradução anterior deste mesmo trecho saiu incompleta: várias frases ficaram de fora. Traduza agora o trecho inteiro, frase por frase, sem pular nem resumir nada.";

/// A resposta da IA sem o que escapou das instruções: bloco de código em
/// volta, marca de página, o travessão de "nada a traduzir".
export function limpar(resposta: string) {
  const texto = resposta
    .trim()
    .replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, "$1")
    .replace(/^\[página \d+\]\s*$/gim, "")
    .replace(/<\/?texto>/g, "")
    .trim();
  return /^[—–-]$/.test(texto) ? "" : texto;
}

/// Linha de parágrafo comum — não título, item de lista, citação ou tabela.
const corrido = (linha: string) =>
  Boolean(linha.trim()) && !/^\s*(#|[-*+]\s|\d+[.)]\s|>|\||```)/.test(linha);

/// Junta os pedaços traduzidos. O corte entre um pedaço e outro cai na
/// virada de página, às vezes no meio de uma frase: quando o pedaço anterior
/// termina sem ponto final e o seguinte começa em minúscula, é o mesmo
/// parágrafo, e as duas metades se emendam.
export function juntar(partes: string[]) {
  let texto = "";
  for (const parte of partes.map((p) => p.trim()).filter(Boolean)) {
    if (!texto) {
      texto = parte;
      continue;
    }
    const ultima = texto.slice(texto.lastIndexOf("\n") + 1);
    const primeira = parte.split("\n", 1)[0];
    const emenda =
      corrido(ultima) &&
      corrido(primeira) &&
      !/[.!?:…"”»)\]*_]$/.test(ultima.trim()) &&
      /^[\p{Ll}(,;]/u.test(primeira.trim());
    texto += emenda ? ` ${parte}` : `\n\n${parte}`;
  }
  return texto;
}

/// O título do texto traduzido: o # do começo do documento. Seção (##) não
/// vale — PDF que começa no meio de um artigo ficaria com "4 Discussão".
export function tituloDo(markdown: string) {
  for (const linha of markdown.split("\n").slice(0, 40)) {
    const achado = linha.match(/^#\s+(.+)$/);
    if (achado) {
      const titulo = achado[1].replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
      if (titulo) return titulo.slice(0, 200);
    }
  }
  return null;
}
