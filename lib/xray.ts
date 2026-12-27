import { z } from "zod";
import { gerar } from "./parceiro";
import { prisma } from "./prisma";
import { textoDaFonte } from "./texto-do-livro";

/// O X-Ray do livro, como o do Kindle: as pessoas, os lugares e os termos que
/// importam para a leitura, cada um com uma explicação curta. Feito uma vez
/// pela IA, em cima do texto do livro, e guardado no próprio livro. No
/// leitor, cada item leva às passagens em que aparece (pela busca).

export type ItemXray = {
  nome: string;
  tipo: "pessoa" | "lugar" | "termo";
  descricao: string;
  /// Outras formas do nome no texto — "Ivan Ilitch", "Ivan", "o juiz".
  apelidos: string[];
};

const SISTEMA = `Você monta o X-Ray de um livro, como o do Kindle: a lista do que a pessoa precisa saber para não se perder na leitura — quem é quem, onde as coisas acontecem e o que significam os termos que o livro usa.

Responda SÓ com JSON, sem bloco de código:
{"itens":[{"nome":"…","tipo":"pessoa","descricao":"…","apelidos":["…"]}]}

- "tipo": "pessoa" (personagem, na ficção; pessoa citada, na não ficção), "lugar" ou "termo" (conceito, ideia, objeto, instituição que o livro usa ou define).
- Só o que importa: o que aparece mais de uma vez ou é essencial. De 10 a 40 itens, do mais importante para o menos.
- "nome": exatamente como aparece no texto.
- "descricao": de uma a três frases, com as suas palavras — quem é, qual o papel, como se liga aos outros; num termo, o que significa no livro. Não conte o final nem reviravoltas.
- "apelidos": outras formas como o texto se refere a ele (sobrenome, apelido, título), para achar no livro. Lista vazia se não houver.
- Português do Brasil, mesmo que o livro esteja em outra língua.`;

const esquema = z.object({
  itens: z
    .array(
      z.object({
        nome: z.string().trim().min(1).max(120),
        tipo: z.enum(["pessoa", "lugar", "termo"]).catch("termo"),
        descricao: z.string().trim().max(800).default(""),
        apelidos: z.array(z.string().trim().min(1).max(120)).max(10).catch([]),
      }),
    )
    .min(1),
});

type Execucao = { erro: string | null };

const global = globalThis as unknown as {
  execucoesXray?: Map<string, Execucao>;
  filaXray?: Promise<unknown>;
};
const execucoes = (global.execucoesXray ??= new Map());

export async function estadoXray(bookId: string) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { xray: true, xrayEm: true },
  });
  const exec = execucoes.get(bookId);
  let itens: ItemXray[] = [];
  try {
    itens = livro?.xray ? (JSON.parse(livro.xray).itens as ItemXray[]) : [];
  } catch {
    itens = [];
  }
  return {
    estado: exec && !exec.erro ? "gerando" : exec?.erro ? "erro" : itens.length ? "pronto" : "nenhum",
    erro: exec?.erro ?? null,
    itens,
    feitoEm: livro?.xrayEm ?? null,
  };
}

/// Põe o livro na fila do X-Ray. Já na fila, não faz nada.
export function iniciarXray(bookId: string) {
  const atual = execucoes.get(bookId);
  if (atual && !atual.erro) return;
  execucoes.set(bookId, { erro: null });
  global.filaXray = (global.filaXray ?? Promise.resolve()).then(() =>
    executar(bookId).then(
      () => execucoes.delete(bookId),
      (e) => {
        console.error("X-Ray falhou", bookId, e);
        const exec = execucoes.get(bookId);
        if (exec) exec.erro = e instanceof Error ? e.message.slice(0, 300) : "Não deu certo. Tenta de novo?";
      },
    ),
  );
}

async function executar(bookId: string) {
  const livro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { title: true, author: true },
  });
  if (!livro) return;
  const trecho = await textoDaFonte(bookId, { tipo: "livro" });
  if (trecho.texto.replace(/\[p\. \d+\]|\s/g, "").length < 500) {
    throw new Error("O livro não tem texto que a IA consiga ler (é escaneado?).");
  }
  const pedido = [
    `Livro: ${livro.title}${livro.author ? ` — ${livro.author}` : ""}`,
    `Texto:\n"""\n${trecho.texto}\n"""`,
    "Monte o X-Ray deste livro.",
  ].join("\n\n");
  const resultado = await gerar(pedido, SISTEMA, { esforco: "medium" });
  if (!resultado.texto) throw new Error(resultado.erro ?? "A IA não respondeu.");
  const inicio = resultado.texto.indexOf("{");
  const fim = resultado.texto.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) throw new Error("A IA não devolveu a lista.");
  const { itens } = esquema.parse(JSON.parse(resultado.texto.slice(inicio, fim + 1)));
  await prisma.book.update({
    where: { id: bookId },
    data: { xray: JSON.stringify({ itens }), xrayEm: new Date() },
  });
}
