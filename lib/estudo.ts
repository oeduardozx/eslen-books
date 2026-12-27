import { z } from "zod";
import { gerar, type Imagem } from "./parceiro";
import { prisma } from "./prisma";
import { textoDaFonte, type Fonte } from "./texto-do-livro";

/// Ferramentas de estudo de cada livro: mapa mental, perguntas, flashcards e
/// rascunho de artigo, feitos pela IA em cima do texto daquele livro — nunca
/// de outro.
///
/// Cada pedido vira uma tarefa no banco e entra numa fila de uma por vez:
/// gerar em cima do livro inteiro pesa (no computador e no limite do Pro), e
/// a tarefa sobrevive a sair da página.

export type TipoGeracao = "mapa" | "perguntas" | "artigo" | "flashcards";

/// Até quantas páginas escaneadas vão como foto num pedido só.
export const MAX_PAGINAS_FOTO = 20;

export class SemTexto extends Error {
  constructor(public paginas: number[]) {
    super("Essa parte do livro é escaneada: não tem texto para ler.");
  }
}

const SISTEMA_MAPA = `Você é um professor montando o mapa mental que vai projetar numa aula sobre um trecho de livro. Quem olhar o mapa sem ter lido o livro precisa entender as ideias — e quem leu precisa conseguir revisar só por ele. Não é resumo página a página: é a matéria organizada para ser aprendida.

Antes de escrever, pense:
1. Qual é a ideia central do trecho, a tese que amarra tudo?
2. Quais conceitos sustentam essa ideia? Dê nome a cada um, mesmo que o autor não dê.
3. Qual é a ordem lógica para ensinar? Em geral: o que é → por que acontece → como aparece na prática → que consequência traz → o que fazer. Siga a lógica da matéria, não a ordem das páginas.

Cada conceito é explicado, não citado:
- o que é, em palavras simples;
- por que acontece ou como funciona;
- um exemplo concreto — do livro, resumido em uma linha, ou do dia a dia;
- a ligação com outro conceito do mapa, quando houver.

Deixe de fora o que não ensina: promessas e propaganda do livro, agradecimentos, biografia do autor, cenário das histórias (profissão, cidade, nomes que não importam), listas que repetem a mesma ideia. Uma história só entra como exemplo de um conceito.

Formato — responda SÓ com o mapa, em Markdown, sem nada antes ou depois e sem bloco de código:
- A primeira linha é "# " com a ideia central, em 2 a 6 palavras.
- "## " para cada ramo principal, um conceito ou grande tema com nome claro: de 4 a 6 ramos num trecho de poucas páginas; de 6 a 9 num capítulo ou no livro inteiro.
- Embaixo de cada ramo, de 3 a 6 tópicos "- ", com subtópicos indentados por 2 espaços, até 3 níveis abaixo do ramo.
- Cada tópico começa com um rótulo em negrito e segue com a explicação: "**Contrato secreto**: acha que ser bom garante ser amado". Até 16 palavras por tópico. Use "**Ex.**:" para exemplo e "→" para causa e consequência.
- Escreva com as suas palavras, claro e didático. Não copie frases do livro. Não ponha número de página.
- Português do Brasil.`;

const SISTEMA_PERGUNTAS = `Você cria perguntas para a pessoa ver se entendeu de verdade um trecho de livro. Responda SÓ com JSON, sem bloco de código, neste formato:

{"perguntas":[
 {"tipo":"multipla","enunciado":"…","opcoes":["…","…","…","…"],"correta":0,"explicacao":"…","pagina":24},
 {"tipo":"aberta","enunciado":"…","resposta":"…","pagina":24}
]}

- 8 perguntas: 5 de múltipla escolha (4 opções, "correta" é o índice de 0 a 3) e 3 abertas.
- Teste entendimento — por quê, como, relação entre ideias, aplicar a um exemplo —, não decoreba de detalhe.
- Alternativas erradas plausíveis; a certa em posições variadas.
- "explicacao": uma ou duas frases, com a ideia do livro que justifica a resposta.
- "resposta" (abertas): o que uma boa resposta precisa conter, em uma a três frases.
- "pagina": a página do texto marcada com "[p. N]" onde está a ideia, ou null.
- Português do Brasil.`;

const SISTEMA_ARTIGO = `Você escreve o rascunho de um artigo de estudo sobre um trecho de livro, para a pessoa editar depois. Responda SÓ com o artigo, em Markdown, sem bloco de código.

- Comece com "# " e um título que diga a ideia central.
- Introdução curta; seções "## " organizando as ideias; citações do livro em "> ", com a página quando houver "[p. N]".
- Quando vierem grifos e notas da pessoa, eles são o fio do artigo: parta do que ela marcou.
- Termine com a seção "## O que levo disso": aplicações práticas, em tópicos.
- Entre 400 e 900 palavras. Tom claro e direto, primeira pessoa quando soar natural.
- Não invente o que o livro não diz. Português do Brasil.`;

const SISTEMA_FLASHCARDS = `Você cria flashcards de revisão espaçada (como no Anki) sobre um trecho de livro. O objetivo é a pessoa lembrar e entender as ideias do livro por anos, gastando poucos segundos em cada cartão.

Um bom cartão é (Andy Matuschak e as 20 regras de Piotr Wozniak):
- Focado: uma ideia só (princípio da informação mínima). Ideia com partes vira um cartão por parte — e, se valer, mais um que amarre as partes.
- Preciso: a pergunta deixa claro que resposta ela quer. Nada de "fale sobre X" ou "o que o autor diz sobre X?".
- Consistente: a mesma pergunta tem sempre a mesma resposta.
- Tratável: quem leu o trecho acerta quase sempre. Resposta curta: uma frase ou poucas palavras.
- Com esforço: obriga a puxar da memória. A pergunta não entrega a resposta; nada de sim ou não.
- Sem listas: nunca "quais são os 5 passos?". E lista do autor (traços, sinais, passos) não vira um cartão por item: pergunte pelo princípio que une a lista, e só faça cartão de um item quando ele for importante sozinho.
- Entendimento antes de decoreba: por quê, como, o que acontece se, qual a diferença entre, como se aplica a um exemplo. Detalhe só quando for importante de verdade.
- Sem interferência: cartões parecidos se confundem na memória. Deixe cada um inconfundível; quando precisar, uma pista de contexto no começo ("No livro, …", "Na fadiga de decisão, …").

Dois tipos:
- "basica": "frente" é a pergunta; "verso", a resposta curta.
- "lacuna": "frente" é uma frase importante, com UM trecho-chave entre {{ }} que some na revisão. Ex.: "Um hábito dura quando vira {{parte da identidade}}, e não só uma meta." Sem "verso".

Responda SÓ com JSON, sem bloco de código:
{"cartoes":[{"tipo":"basica","frente":"…","verso":"…","extra":"…","pagina":24},{"tipo":"lacuna","frente":"… {{…}} …","extra":"…","pagina":30}]}
- "extra" (opcional): uma frase que explica o porquê ou dá um exemplo, mostrada depois da resposta.
- "pagina": a página marcada com "[p. N]" onde está a ideia, ou null.
- Quantidade: o que o trecho merece — um cartão por ideia que vale lembrar daqui a um ano, não por frase. Regra de bolso: no máximo 1 a 2 por página; de 8 a 25 num capítulo e até 40 no livro inteiro. Mais não é melhor: cada cartão custa minutos de revisão por anos.
- Mais ou menos uma lacuna para cada três básicas.
- Não repita cartões que a pessoa já tem (lista abaixo, quando houver).
- Português do Brasil, mesmo que o livro esteja em outra língua.`;

const SISTEMA_CORRECAO = `Você corrige a resposta de uma pessoa a uma pergunta de estudo sobre um livro. Responda SÓ com JSON, sem bloco de código: {"nota":"certo"|"quase"|"errado","comentario":"…"}

- "certo": pegou a ideia central, mesmo com outras palavras. "quase": no caminho, faltou algo importante. "errado": não pegou a ideia.
- "comentario": uma ou duas frases, casual e direto, dizendo o que acertou e o que faltou, com a página quando souber.
- Português do Brasil.`;

const perguntasSchema = z.object({
  perguntas: z
    .array(
      z.discriminatedUnion("tipo", [
        z.object({
          tipo: z.literal("multipla"),
          enunciado: z.string().min(3),
          opcoes: z.array(z.string().min(1)).length(4),
          correta: z.number().int().min(0).max(3),
          explicacao: z.string().default(""),
          pagina: z.number().int().nullable().optional(),
        }),
        z.object({
          tipo: z.literal("aberta"),
          enunciado: z.string().min(3),
          resposta: z.string().default(""),
          pagina: z.number().int().nullable().optional(),
        }),
      ]),
    )
    .min(1),
});

export type Pergunta = z.infer<typeof perguntasSchema>["perguntas"][number];

const cartoesSchema = z.object({
  cartoes: z
    .array(
      z.object({
        tipo: z.enum(["basica", "lacuna"]).catch("basica"),
        frente: z.string().trim().min(3).max(2000),
        verso: z.string().trim().max(2000).default(""),
        extra: z.string().trim().max(2000).nullish(),
        pagina: z.number().int().nullish(),
      }),
    )
    .min(1),
});

/// O primeiro objeto JSON da resposta, mesmo com texto ou cerca de código em
/// volta.
function lerJson(texto: string): unknown {
  const inicio = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (inicio === -1 || fim <= inicio) throw new Error("A IA não devolveu JSON.");
  return JSON.parse(texto.slice(inicio, fim + 1));
}

function semCerca(texto: string) {
  return texto
    .replace(/^\s*```[a-z]*\s*\n/i, "")
    .replace(/\n```\s*$/, "")
    .trim();
}

let fila: Promise<unknown> = Promise.resolve();

/// Registra o pedido e põe na fila. Erros que dá para ver antes (livro sem
/// texto, capítulo que não existe) voltam na hora.
export async function iniciarGeracao(
  bookId: string,
  tipo: TipoGeracao,
  fonte: Fonte,
  extra: { imagens?: Imagem[]; foco?: string | null } = {},
) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { title: true, author: true },
  });
  if (!livro) throw new Error("Livro não encontrado.");

  const trecho = await textoDaFonte(bookId, fonte);
  const imagens = extra.imagens ?? [];
  const paginas = trecho.texto.match(/\[p\. \d+\]/g)?.length ?? 0;
  // Mais da metade das páginas sem texto: é escaneado, precisa das fotos.
  if (
    fonte.tipo !== "grifos" &&
    imagens.length === 0 &&
    trecho.paginasSemTexto.length > Math.max(paginas, 1) / 2
  ) {
    throw new SemTexto(trecho.paginasSemTexto);
  }
  if (fonte.tipo === "grifos" && !trecho.texto) {
    throw new Error("Esse livro ainda não tem grifos.");
  }

  const tarefa = await prisma.tarefaEstudo.create({
    data: { bookId, tipo, fonte: trecho.rotulo },
  });

  // Os cartões que o livro já tem, para a IA não repetir.
  const existentes =
    tipo === "flashcards"
      ? (
          await prisma.flashcard.findMany({
            where: { bookId },
            select: { frente: true },
            orderBy: { criadoEm: "desc" },
            take: 200,
          })
        ).map((c) => `- ${c.frente.replace(/\s+/g, " ").slice(0, 160)}`)
      : [];

  const contexto = [
    `Livro: ${livro.title}${livro.author ? ` — ${livro.author}` : ""}`,
    `Trecho: ${trecho.rotulo}`,
    extra.foco ? `Foco pedido: ${extra.foco}` : "",
    imagens.length
      ? `As páginas vão como fotos (${imagens.length}), na ordem. Leia o texto por elas.`
      : "",
    trecho.texto ? `Texto:\n"""\n${trecho.texto}\n"""` : "",
    existentes.length
      ? `Cartões que a pessoa já tem (não repita):\n${existentes.join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  fila = fila.then(() => executar(tarefa.id, bookId, tipo, trecho.rotulo, contexto, imagens));
  return tarefa;
}

async function executar(
  tarefaId: string,
  bookId: string,
  tipo: TipoGeracao,
  rotulo: string,
  contexto: string,
  imagens: Imagem[],
) {
  try {
    const sistema =
      tipo === "mapa"
        ? SISTEMA_MAPA
        : tipo === "perguntas"
          ? SISTEMA_PERGUNTAS
          : tipo === "flashcards"
            ? SISTEMA_FLASHCARDS
            : SISTEMA_ARTIGO;
    const pedido =
      tipo === "mapa"
        ? "Faça o mapa mental deste trecho."
        : tipo === "perguntas"
          ? "Crie as perguntas sobre este trecho."
          : tipo === "flashcards"
            ? "Crie os flashcards deste trecho."
            : "Escreva o rascunho do artigo de estudo sobre este trecho.";

    const resultado = await gerar(`${contexto}\n\n${pedido}`, sistema, { imagens });
    if (!resultado.texto) throw new Error(resultado.erro ?? "A IA não respondeu.");

    let resultadoId: string;
    if (tipo === "mapa") {
      let markdown = semCerca(resultado.texto);
      if (!markdown.startsWith("# ")) markdown = `# ${rotulo}\n\n${markdown}`;
      const mapa = await prisma.mapaMental.create({
        data: { bookId, titulo: rotulo, fonte: rotulo, markdown },
      });
      resultadoId = mapa.id;
    } else if (tipo === "perguntas") {
      const { perguntas } = perguntasSchema.parse(lerJson(resultado.texto));
      const questionario = await prisma.questionario.create({
        data: { bookId, titulo: rotulo, fonte: rotulo, perguntas: JSON.stringify(perguntas) },
      });
      resultadoId = questionario.id;
    } else if (tipo === "flashcards") {
      const { cartoes } = cartoesSchema.parse(lerJson(resultado.texto));
      // Lacuna sem {{ }} não esconde nada, e pergunta sem resposta não serve.
      const validos = cartoes.filter((c) =>
        c.tipo === "lacuna" ? /\{\{[\s\S]+?\}\}/.test(c.frente) : Boolean(c.verso),
      );
      if (!validos.length) throw new Error("A IA não devolveu nenhum cartão aproveitável.");
      const maior = await prisma.flashcard.aggregate({ where: { bookId }, _max: { ordem: true } });
      const base = (maior._max.ordem ?? 0) + 1;
      // Os novos entram na ordem do livro: pela página, quando houver.
      const ordenados = validos
        .map((c, i) => ({ c, i }))
        .sort((a, b) => (a.c.pagina ?? 1e9) - (b.c.pagina ?? 1e9) || a.i - b.i);
      await prisma.flashcard.createMany({
        data: ordenados.map(({ c }, i) => ({
          bookId,
          tipo: c.tipo,
          frente: c.frente,
          verso: c.tipo === "lacuna" ? "" : c.verso,
          extra: c.extra || null,
          pagina: c.pagina ?? null,
          fonte: rotulo,
          ordem: base + i,
        })),
      });
      // A tela só precisa saber quantos entraram.
      resultadoId = String(ordenados.length);
    } else {
      const conteudo = semCerca(resultado.texto);
      const titulo = conteudo.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? `Estudo · ${rotulo}`;
      const artigo = await prisma.artigo.create({
        data: {
          bookId,
          titulo: titulo.slice(0, 200),
          // O título já fica no campo próprio; sai do corpo.
          conteudo: conteudo.replace(/^#\s+.+\n+/, ""),
        },
      });
      resultadoId = artigo.id;
    }

    await prisma.tarefaEstudo.update({
      where: { id: tarefaId },
      data: { estado: "pronto", resultadoId },
    });
  } catch (e) {
    await prisma.tarefaEstudo
      .update({
        where: { id: tarefaId },
        data: {
          estado: "erro",
          erro: e instanceof Error ? e.message.slice(0, 500) : "Algo deu errado.",
        },
      })
      .catch(() => {});
  }
}

/// Tarefas "rodando" de antes de o servidor reiniciar nunca vão terminar.
export async function marcarInterrompidas(bookId: string) {
  await prisma.tarefaEstudo.updateMany({
    where: {
      bookId,
      estado: "rodando",
      criadaEm: { lt: new Date(Date.now() - 20 * 60_000) },
    },
    data: { estado: "erro", erro: "Interrompida — o servidor reiniciou no meio." },
  });
}

const correcaoSchema = z.object({
  nota: z.enum(["certo", "quase", "errado"]),
  comentario: z.string(),
});

/// Corrige uma resposta aberta. Direto, sem fila: a pessoa está esperando.
export async function corrigirResposta(
  livro: { title: string; author: string | null },
  pergunta: { enunciado: string; resposta: string; pagina?: number | null },
  respostaDaPessoa: string,
) {
  const prompt = [
    `Livro: ${livro.title}${livro.author ? ` — ${livro.author}` : ""}`,
    `Pergunta: ${pergunta.enunciado}`,
    `O que uma boa resposta precisa conter: ${pergunta.resposta}${
      pergunta.pagina ? ` (p. ${pergunta.pagina})` : ""
    }`,
    `Resposta da pessoa: ${respostaDaPessoa}`,
  ].join("\n\n");
  const resultado = await gerar(prompt, SISTEMA_CORRECAO);
  if (!resultado.texto) throw new Error(resultado.erro ?? "A IA não respondeu.");
  return correcaoSchema.parse(lerJson(resultado.texto));
}
