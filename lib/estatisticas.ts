import { prisma } from "./prisma";

export function hojeIso(data = new Date()) {
  // Data local em AAAA-MM-DD; toISOString() usaria UTC e viraria o dia cedo.
  const deslocado = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
  return deslocado.toISOString().slice(0, 10);
}

/// Conta os dias seguidos com leitura, terminando hoje ou ontem.
export function contarSequencia(dias: { has: (dia: string) => boolean }) {
  const hoje = new Date();
  if (!dias.has(hojeIso(hoje))) {
    const ontem = new Date(hoje);
    ontem.setDate(ontem.getDate() - 1);
    // Ainda não leu hoje: a sequência de ontem continua valendo.
    if (!dias.has(hojeIso(ontem))) return 0;
    hoje.setDate(hoje.getDate() - 1);
  }

  let sequencia = 0;
  const cursor = new Date(hoje);
  while (dias.has(hojeIso(cursor))) {
    sequencia += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return sequencia;
}

/// Meta do ano, sequência e os dias com leitura do último ano — cada dia
/// (AAAA-MM-DD) com os segundos lidos nele —, para o calendário do painel.
export async function lerEstatisticas() {
  const [config, registros] = await Promise.all([
    prisma.setting.findUnique({ where: { id: 1 } }),
    prisma.readingDay.findMany({ orderBy: { date: "desc" }, take: 400 }),
  ]);

  const dias = new Map(registros.map((d) => [d.date, d.segundos]));

  return {
    meta: config?.annualGoal ?? 12,
    sequencia: contarSequencia(dias),
    dias,
  };
}

/// Chamado sempre que há progresso de leitura, para alimentar a sequência.
export async function registrarDiaDeLeitura() {
  const date = hojeIso();
  await prisma.readingDay
    .upsert({ where: { date }, create: { date }, update: {} })
    .catch(() => {});
}

/// Chamado quando o leitor de artigos salva progresso: o dia entra no
/// calendário de artigos do painel.
export async function registrarDiaDeArtigo() {
  const date = hojeIso();
  await prisma.diaLeituraArtigo
    .upsert({ where: { date }, create: { date }, update: {} })
    .catch(() => {});
}
