import {
  contarHoje,
  ESTADO,
  fimDoDia,
  inicioDoDia,
  NOVOS_POR_DIA,
  paraCartao,
  REVISOES_POR_DIA,
  ADIANTAR_MS,
} from "./flashcards";
import { prisma } from "./prisma";

/// Quantos novos e quantas revisões o livro já teve hoje — o que sobra do
/// limite do dia. A revisão guarda o estado de antes: "novo" é cartão visto
/// pela primeira vez.
export async function feitosHoje(bookId: string, agora = new Date()) {
  const desde = inicioDoDia(agora);
  const grupos = await prisma.revisaoFlashcard.groupBy({
    by: ["state"],
    where: { bookId, revisadoEm: { gte: desde } },
    _count: { _all: true },
  });
  const n = (s: number) => grupos.find((g) => g.state === s)?._count._all ?? 0;
  return { novos: n(ESTADO.novo), revisoes: n(ESTADO.revisao) };
}

/// Só os números, para a aba: quantos cartões e quantos são pra hoje.
export async function resumoDosCartoes(bookId: string, agora = new Date()) {
  const [linhas, feitos] = await Promise.all([
    prisma.flashcard.findMany({
      where: { bookId },
      select: { state: true, due: true, suspenso: true },
    }),
    feitosHoje(bookId, agora),
  ]);
  const h = contarHoje(
    linhas.map((l) => ({ ...l, due: l.due.toISOString() })),
    feitos,
    agora,
  );
  return { total: linhas.length, hoje: h.novos + h.aprendendo + h.revisar };
}

/// O baralho inteiro do livro, com o que é pra hoje.
export async function baralho(bookId: string, agora = new Date()) {
  const [linhas, feitos] = await Promise.all([
    prisma.flashcard.findMany({
      where: { bookId },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
    }),
    feitosHoje(bookId, agora),
  ]);
  const cartoes = linhas.map(paraCartao);
  const fim = fimDoDia(agora).getTime();
  // Quando é a próxima revisão, se hoje já acabou.
  const futuras = cartoes
    .filter((c) => !c.suspenso && c.state !== ESTADO.novo && new Date(c.due).getTime() >= fim)
    .map((c) => new Date(c.due).getTime());
  return {
    cartoes,
    hoje: contarHoje(cartoes, feitos, agora),
    feitosHoje: feitos,
    proxima: futuras.length ? new Date(Math.min(...futuras)).toISOString() : null,
  };
}

/// O que entra numa sessão de revisão agora, respeitando os limites do dia.
/// A tela intercala: aprendendo quando vence, revisões e novos misturados.
export async function filaDeHoje(bookId: string, agora = new Date()) {
  const feitos = await feitosHoje(bookId, agora);
  const [aprendendo, revisoes, novos] = await Promise.all([
    prisma.flashcard.findMany({
      where: {
        bookId,
        suspenso: false,
        state: { in: [ESTADO.aprendendo, ESTADO.reaprendendo] },
        due: { lte: new Date(agora.getTime() + ADIANTAR_MS) },
      },
      orderBy: { due: "asc" },
    }),
    prisma.flashcard.findMany({
      where: { bookId, suspenso: false, state: ESTADO.revisao, due: { lt: fimDoDia(agora) } },
      orderBy: { due: "asc" },
      take: Math.max(0, REVISOES_POR_DIA - feitos.revisoes),
    }),
    prisma.flashcard.findMany({
      where: { bookId, suspenso: false, state: ESTADO.novo },
      orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
      take: Math.max(0, NOVOS_POR_DIA - feitos.novos),
    }),
  ]);
  return {
    aprendendo: aprendendo.map(paraCartao),
    revisoes: revisoes.map(paraCartao),
    novos: novos.map(paraCartao),
  };
}
