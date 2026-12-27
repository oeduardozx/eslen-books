import { fsrs, Rating, State, type Card, type Grade } from "ts-fsrs";

/// Os flashcards de estudo, revisados como no Anki de hoje: o agendamento é o
/// FSRS-6 (padrão do Anki desde a 25.07), pela biblioteca oficial ts-fsrs, com
/// as mesmas escolhas padrão do Anki:
///
/// - retenção desejada de 90%: cada cartão volta quando a chance de lembrar
///   cai para 90% — mais alto que isso, o trabalho cresce muito;
/// - passos de aprendizagem de 1 e 10 minutos, e de 10 minutos ao errar um
///   cartão já aprendido (o Anki desaconselha passos de um dia ou mais com o
///   FSRS);
/// - intervalo máximo de 100 anos e um pouco de sorteio ("fuzz") nos
///   intervalos longos, para os cartões do mesmo dia não voltarem juntos;
/// - 20 cartões novos e 200 revisões por dia, por livro;
/// - o dia vira às 4 da manhã: estudar de madrugada ainda conta como ontem.
///
/// Este arquivo roda na tela e no servidor: a tela usa para mostrar, em cada
/// botão, quando o cartão volta; o servidor, para gravar.

export const agendador = fsrs({
  request_retention: 0.9,
  maximum_interval: 36500,
  enable_fuzz: true,
  enable_short_term: true,
  learning_steps: ["1m", "10m"],
  relearning_steps: ["10m"],
});

export const NOVOS_POR_DIA = 20;
export const REVISOES_POR_DIA = 200;
/// Sem mais nada para revisar, cartões em aprendizagem que venceriam nos
/// próximos 20 minutos já entram (o "aprender adiantado" do Anki).
export const ADIANTAR_MS = 20 * 60_000;
/// Errou 8 vezes: o cartão provavelmente está mal escrito (o "sanguessuga"
/// do Anki). Vale reescrever.
export const LIMITE_SANGUESSUGA = 8;
const HORA_VIRADA = 4;

export const NOTAS = [
  { nota: Rating.Again as Grade, rotulo: "Errei", tecla: "1" },
  { nota: Rating.Hard as Grade, rotulo: "Difícil", tecla: "2" },
  { nota: Rating.Good as Grade, rotulo: "Bom", tecla: "3" },
  { nota: Rating.Easy as Grade, rotulo: "Fácil", tecla: "4" },
] as const;

export const ESTADO = {
  novo: State.New as number,
  aprendendo: State.Learning as number,
  revisao: State.Review as number,
  reaprendendo: State.Relearning as number,
};

/// O cartão como a tela recebe: datas em texto.
export type Cartao = {
  id: string;
  tipo: "basica" | "lacuna";
  frente: string;
  verso: string;
  extra: string | null;
  pagina: number | null;
  fonte: string | null;
  suspenso: boolean;
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: number;
  lastReview: string | null;
};

type Linha = Omit<Cartao, "due" | "lastReview" | "tipo"> & {
  tipo: string;
  due: Date | string;
  lastReview: Date | string | null;
};

export function paraCartao(l: Linha): Cartao {
  return {
    id: l.id,
    tipo: l.tipo === "lacuna" ? "lacuna" : "basica",
    frente: l.frente,
    verso: l.verso,
    extra: l.extra,
    pagina: l.pagina,
    fonte: l.fonte,
    suspenso: l.suspenso,
    due: new Date(l.due).toISOString(),
    stability: l.stability,
    difficulty: l.difficulty,
    elapsedDays: l.elapsedDays,
    scheduledDays: l.scheduledDays,
    learningSteps: l.learningSteps,
    reps: l.reps,
    lapses: l.lapses,
    state: l.state,
    lastReview: l.lastReview ? new Date(l.lastReview).toISOString() : null,
  };
}

/// Do banco (ou da tela) para o `Card` do ts-fsrs.
export function paraFsrs(c: Cartao | Linha): Card {
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsedDays,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as State,
    last_review: c.lastReview ? new Date(c.lastReview) : undefined,
  };
}

/// Do `Card` do ts-fsrs para os campos do banco.
export function doFsrs(card: Card) {
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as number,
    lastReview: card.last_review ?? null,
  };
}

/// Onde começa o "hoje" do estudo: 4 da manhã (de ontem, se ainda não deu 4h).
export function inicioDoDia(agora = new Date()) {
  const d = new Date(agora);
  if (d.getHours() < HORA_VIRADA) d.setDate(d.getDate() - 1);
  d.setHours(HORA_VIRADA, 0, 0, 0);
  return d;
}

export function fimDoDia(agora = new Date()) {
  const d = inicioDoDia(agora);
  d.setDate(d.getDate() + 1);
  return d;
}

/// "<1 min", "6 min", "3 h", "4 d", "2 m", "1,3 a" — como nos botões do Anki.
export function intervalo(de: Date, ate: Date) {
  const min = (ate.getTime() - de.getTime()) / 60_000;
  if (min < 1) return "<1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (h < 24) return `${Math.round(h)} h`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)} d`;
  const m = d / 30.44;
  if (m < 12) return `${Math.round(m * 10) / 10}`.replace(".", ",") + " m";
  return `${Math.round((d / 365.25) * 10) / 10}`.replace(".", ",") + " a";
}

/// Quando o cartão volta em cada uma das quatro respostas.
export function previa(c: Cartao, agora = new Date()) {
  const opcoes = agendador.repeat(paraFsrs(c), agora);
  return Object.fromEntries(
    NOTAS.map(({ nota }) => [nota, intervalo(agora, opcoes[nota].card.due)]),
  ) as Record<Grade, string>;
}

/// A frase da lacuna em pedaços: o trecho entre {{ }} é a resposta.
export function partesDaLacuna(frente: string) {
  const m = /\{\{([\s\S]+?)\}\}/.exec(frente);
  if (!m) return { antes: frente, resposta: "", depois: "" };
  return {
    antes: frente.slice(0, m.index),
    resposta: m[1].trim(),
    depois: frente.slice(m.index + m[0].length),
  };
}

/// O que conta como "pra hoje": o que está aprendendo e já venceu (ou vence
/// nos próximos 20 min), as revisões que vencem até o fim do dia — até o
/// limite —, e os novos que ainda cabem no limite do dia.
export function contarHoje(
  cartoes: Pick<Cartao, "state" | "due" | "suspenso">[],
  jaHoje: { novos: number; revisoes: number },
  agora = new Date(),
) {
  const fim = fimDoDia(agora).getTime();
  const logo = agora.getTime() + ADIANTAR_MS;
  let novos = 0;
  let aprendendo = 0;
  let revisar = 0;
  for (const c of cartoes) {
    if (c.suspenso) continue;
    const due = new Date(c.due).getTime();
    if (c.state === ESTADO.novo) novos++;
    else if (c.state === ESTADO.revisao) {
      if (due < fim) revisar++;
    } else if (due <= logo) aprendendo++;
  }
  return {
    novos: Math.max(0, Math.min(novos, NOVOS_POR_DIA - jaHoje.novos)),
    aprendendo,
    revisar: Math.max(0, Math.min(revisar, REVISOES_POR_DIA - jaHoje.revisoes)),
  };
}
