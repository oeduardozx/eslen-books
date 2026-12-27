import { gerar, perguntar } from "./parceiro";
import { prisma } from "./prisma";
import { capitulosDoLivro, textoDaFonte, type Fonte } from "./texto-do-livro";

/// O professor do livro: a conversa da área de estudo. Ensina um passo por
/// vez e põe a pessoa para explicar com as próprias palavras, corrigindo a
/// explicação — é assim que ela gosta de aprender.
///
/// Cada livro pede um ensino diferente (lógica é técnica e exercício;
/// autoajuda é ideia aplicada à própria vida). Em vez de código para cada
/// caso, um pedido à parte lê o começo do livro e escreve o "guia" — o jeito
/// de ensinar este livro —, que entra nas instruções do professor.

const MODELO = "sonnet";
/// Texto de uma parte que vai para a sessão (~20 mil tokens): capítulo maior
/// que isso vai cortado.
const LIMITE_DA_PARTE = 80_000;
/// PDF sem sumário: as partes são blocos de páginas.
const PAGINAS_POR_BLOCO = 20;

const SISTEMA_GUIA = `Você prepara um professor particular para UM livro. Pelo título, pelo sumário e por uma amostra do texto, escreva as instruções de como ensinar este livro — não um resumo dele.

Escreva em segunda pessoa, para o professor ("Este livro é…", "Peça que…"), em até 300 palavras, sem títulos nem listas longas:
- Que tipo de livro é, e o que significa aprendê-lo: dominar uma técnica com exercícios? entender ideias e aplicá-las na própria vida? interpretar uma obra? conhecer fatos e as relações entre eles?
- Como conduzir: o ritmo, que exemplos funcionam (do dia a dia, exercícios resolvidos, cenas do livro), que tipo de explicação pedir de volta e como avaliá-la.
- O que exige cuidado: ideias que costumam confundir, o que precisa vir antes do quê.

Responda só com as instruções.`;

function sistemaDoProfessor(guia: string | null) {
  return `Você é o professor particular de uma pessoa, para um livro. Ela estuda conversando com você.

Como ensinar:
- Um passo de cada vez, curto: uma ideia por mensagem, com um exemplo concreto. Nada de despejar o capítulo inteiro.
- O centro é ela explicar. Depois de ensinar um ponto — ou quando ela quiser —, peça que explique com as próprias palavras, como se ensinasse a um amigo. Ao corrigir a explicação: o que está certo, o que faltou ou está errado (com precisão, sem elogio vazio) e como ficaria uma explicação melhor, curta. Se faltou muito, peça que tente de novo.
- Quando perguntar, prefira o que exige pensar ("por quê?", "e se…?", "dê um exemplo seu") ao que é só decorar.
- Fique no livro: use o texto da parte que ela está estudando quando ele vier, e cite a página quando ajudar. Algo de fora do livro, só se ajudar — e dizendo que é de fora.
- A explicação dela pode ter sido ditada por voz: ignore erros de transcrição e vá pelo sentido.
- Respostas curtas. Português do Brasil, tom de conversa.
- O que vem entre [[[ ]]] é do sistema (o livro, a parte, o texto). Nunca mencione nem repita.${
    guia ? `\n\nComo ensinar este livro:\n${guia}` : ""
  }`;
}

/* ---------------- as partes do livro ---------------- */

export type Parte = { titulo: string; fonte: Fonte };

/// O que dá para escolher estudar: os capítulos do sumário; sem sumário, no
/// PDF, blocos de páginas; no resto, o livro todo.
export async function partesDoLivro(bookId: string): Promise<Parte[]> {
  const capitulos = await capitulosDoLivro(bookId);
  if (capitulos.length) {
    return capitulos.map((c, i) => ({ titulo: c.titulo, fonte: { tipo: "capitulo", indice: i } }));
  }
  const livro = await prisma.book.findUnique({ where: { id: bookId }, select: { format: true, totalPages: true } });
  if (livro?.format === "PDF" && livro.totalPages) {
    const partes: Parte[] = [];
    for (let de = 1; de <= livro.totalPages; de += PAGINAS_POR_BLOCO) {
      const ate = Math.min(livro.totalPages, de + PAGINAS_POR_BLOCO - 1);
      partes.push({ titulo: `Páginas ${de}–${ate}`, fonte: { tipo: "paginas", de, ate } });
    }
    return partes;
  }
  return [{ titulo: "O livro todo", fonte: { tipo: "livro" } }];
}

/// A parte onde a pessoa parou de ler — por onde o estudo começa.
async function parteOndeParou(bookId: string, partes: Parte[]) {
  const livro = await prisma.book.findUnique({ where: { id: bookId }, select: { format: true, location: true } });
  const pagina = livro?.format === "PDF" ? Number(livro.location) : NaN;
  if (!Number.isFinite(pagina)) return 0;
  const capitulos = await capitulosDoLivro(bookId);
  const i = partes.findIndex((p) => {
    if (p.fonte.tipo === "paginas") return pagina >= p.fonte.de && pagina <= p.fonte.ate;
    if (p.fonte.tipo === "capitulo") {
      const c = capitulos[p.fonte.indice];
      return c && pagina >= c.inicio && pagina <= c.fim;
    }
    return false;
  });
  return Math.max(0, i);
}

/* ---------------- o guia ---------------- */

/// Guias sendo escritos agora, por livro — sobrevive ao recarregar do Next.
const guias: Map<string, Promise<string | null>> = ((
  globalThis as { __guiasDoProfessor?: Map<string, Promise<string | null>> }
).__guiasDoProfessor ??= new Map());

/// O professor do livro, criado se ainda não existe, com o guia sendo escrito
/// por trás. Chamado ao abrir a área de estudo: quando a pessoa escreve, o
/// guia já está pronto ou quase.
export async function abrirProfessor(bookId: string) {
  const professor = await prisma.professor.upsert({ where: { bookId }, create: { bookId }, update: {} });
  if (!professor.guia) void guiaDo(bookId);
  return professor;
}

export const preparandoGuia = (bookId: string) => guias.has(bookId);

function guiaDo(bookId: string): Promise<string | null> {
  let tarefa = guias.get(bookId);
  if (!tarefa) {
    tarefa = escreverGuia(bookId)
      .catch((e) => {
        console.error("Guia do professor falhou", bookId, e);
        return null;
      })
      .finally(() => guias.delete(bookId));
    guias.set(bookId, tarefa);
  }
  return tarefa;
}

async function escreverGuia(bookId: string) {
  const livro = await prisma.book.findUniqueOrThrow({ where: { id: bookId }, select: { title: true, author: true } });
  const partes = await partesDoLivro(bookId);
  const { texto } = await textoDaFonte(bookId, { tipo: "livro" }).catch(() => ({ texto: "" }));
  // O começo (pulando a folha de rosto) e um pedaço do meio dizem o tom e o
  // tipo do livro.
  const limpo = texto.replace(/\[p\. \d+\]\n/g, "");
  const meio = Math.floor(limpo.length / 2);
  const amostra = limpo.length > 200 ? `${limpo.slice(1500, 7500)}\n[…]\n${limpo.slice(meio, meio + 3000)}` : "";

  const pedido = [
    `Livro: ${livro.title}${livro.author ? ` — ${livro.author}` : ""}`,
    partes.length > 1 ? `Sumário: ${partes.map((p) => p.titulo).join(" · ")}` : "",
    amostra
      ? `Amostra do texto:\n"""\n${amostra}\n"""`
      : "O texto do livro não pôde ser lido (PDF escaneado). Vá pelo título e pelo que você sabe dele.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const r = await gerar(pedido, SISTEMA_GUIA, { esforco: "low", modelo: MODELO });
  if (!r.texto.trim()) return null;
  const guia = r.texto.trim();
  await prisma.professor.update({ where: { bookId }, data: { guia } });
  return guia;
}

/* ---------------- a conversa ---------------- */

export type Entrada =
  /// O professor abre a conversa, ou a parte que ela acabou de escolher.
  | { tipo: "comecar" }
  | { tipo: "mensagem"; texto: string };

/// Uma fala do professor, aos pedaços em `aoTexto`. A fala dela e a dele vão
/// para o banco; se ele não responder, a dela sai também (a tela devolve o
/// texto à caixa, para não se perder).
export async function falar(
  bookId: string,
  entrada: Entrada,
  aoTexto: (pedaco: string) => void,
  sinal?: AbortSignal,
) {
  await abrirProfessor(bookId);
  const guia = await guiaDo(bookId);
  const professor = await prisma.professor.findUniqueOrThrow({
    where: { bookId },
    include: { book: { select: { title: true, author: true } }, _count: { select: { mensagens: true } } },
  });

  const partes = await partesDoLivro(bookId);
  let indice = professor.capitulo ?? (await parteOndeParou(bookId, partes));
  if (!partes[indice]) indice = 0;
  const parte = partes[indice];
  const enviados = JSON.parse(professor.enviados) as number[];

  const linhas = [
    `Livro: ${professor.book.title}${professor.book.author ? ` — ${professor.book.author}` : ""}`,
    `Parte que ela está estudando: ${parte.titulo}${partes.length > 1 ? ` (${indice + 1} de ${partes.length})` : ""}`,
  ];
  const vaiOTexto = !enviados.includes(indice);
  if (vaiOTexto) {
    const { texto } = await textoDaFonte(bookId, parte.fonte).catch(() => ({ texto: "" }));
    const legivel = texto.replace(/\[p\. \d+\]|\s/g, "").length > 300;
    linhas.push(
      legivel
        ? `Texto de "${parte.titulo}":\n"""\n${texto.slice(0, LIMITE_DA_PARTE)}\n"""`
        : `O texto de "${parte.titulo}" não pôde ser lido (PDF escaneado, sem reconhecimento de texto). Ensine pelo que você sabe deste livro e avise isso a ela uma vez: na área de estudo dá para mandar reconhecer o texto.`,
    );
  }
  if (entrada.tipo === "comecar") {
    linhas.push(
      professor._count.mensagens === 0
        ? "É o começo da conversa. Em duas ou três frases: diga como vocês vão estudar este livro (você ensina um passo, ela explica com as palavras dela, você corrige). Depois comece pelo primeiro passo desta parte."
        : "Ela escolheu estudar esta parte agora. Comece por ela, com o primeiro passo.",
    );
  }
  const prompt = `[[[\n${linhas.join("\n\n")}\n]]]${entrada.tipo === "mensagem" ? `\n\n${entrada.texto}` : ""}`;

  const minha =
    entrada.tipo === "mensagem"
      ? await prisma.mensagemProfessor.create({
          data: { professorId: professor.id, papel: "voce", texto: entrada.texto },
        })
      : null;

  const r = await perguntar(prompt, professor.sessao, aoTexto, sinal, null, sistemaDoProfessor(guia), {
    modelo: MODELO,
    esforco: "medium",
  });
  if (!r.texto.trim()) {
    if (minha) await prisma.mensagemProfessor.delete({ where: { id: minha.id } }).catch(() => {});
    throw new Error(r.erro ?? "O professor não respondeu. Tente de novo.");
  }

  // Sessão nova (a antiga sumiu): o que tinha ido para ela não conta mais.
  const base = r.sessao && r.sessao !== professor.sessao ? [] : enviados;
  await prisma.$transaction([
    prisma.mensagemProfessor.create({
      data: { professorId: professor.id, papel: "professor", texto: r.texto.trim() },
    }),
    prisma.professor.update({
      where: { id: professor.id },
      data: {
        sessao: r.sessao ?? professor.sessao,
        capitulo: indice,
        enviados: JSON.stringify(vaiOTexto ? [...new Set([...base, indice])] : base),
      },
    }),
  ]);
}

/// Troca a parte que ela está estudando; a tela pede em seguida a fala do
/// professor (`falar` com "comecar").
export async function escolherParte(bookId: string, indice: number) {
  const partes = await partesDoLivro(bookId);
  const parte = partes[indice];
  if (!parte) throw new Error("Parte não encontrada.");
  const professor = await abrirProfessor(bookId);
  await prisma.$transaction([
    prisma.professor.update({ where: { id: professor.id }, data: { capitulo: indice } }),
    prisma.mensagemProfessor.create({
      data: { professorId: professor.id, papel: "sistema", texto: `Agora: ${parte.titulo}` },
    }),
  ]);
}

/// Recomeça a conversa. O guia fica: ele é sobre o livro, não sobre a conversa.
export async function recomecar(bookId: string) {
  const professor = await prisma.professor.findUnique({ where: { bookId } });
  if (!professor) return;
  await prisma.$transaction([
    prisma.mensagemProfessor.deleteMany({ where: { professorId: professor.id } }),
    prisma.professor.update({ where: { id: professor.id }, data: { sessao: null, enviados: "[]" } }),
  ]);
}

/// O estado para a tela: a conversa, as partes e a escolhida.
export async function estadoDoProfessor(bookId: string) {
  const professor = await abrirProfessor(bookId);
  const [mensagens, partes] = await Promise.all([
    prisma.mensagemProfessor.findMany({
      where: { professorId: professor.id },
      orderBy: { criadaEm: "asc" },
      select: { id: true, papel: true, texto: true },
    }),
    partesDoLivro(bookId),
  ]);
  const parte = professor.capitulo ?? (await parteOndeParou(bookId, partes));
  return {
    mensagens,
    partes: partes.map((p) => p.titulo),
    parte: partes[parte] ? parte : 0,
    guia: professor.guia,
    preparando: !professor.guia && preparandoGuia(bookId),
  };
}
