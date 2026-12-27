/// "hoje", "ontem", "há 3 dias"…
///
/// Calculado no servidor de propósito: o texto depende do relógio, e fazer a
/// conta no cliente produziria uma frase diferente da que veio renderizada —
/// o React acusa hidratação divergente e o texto pisca.

const DIA = 86_400_000;

function inicioDoDia(data: Date) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime();
}

export function haQuanto(data: Date | null, agora = new Date()): string | null {
  if (!data) return null;

  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(data)) / DIA);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;

  if (dias < 30) {
    const semanas = Math.floor(dias / 7);
    return semanas === 1 ? "há 1 semana" : `há ${semanas} semanas`;
  }

  if (dias < 365) {
    const meses = Math.floor(dias / 30);
    return meses === 1 ? "há 1 mês" : `há ${meses} meses`;
  }

  const anos = Math.floor(dias / 365);
  return anos === 1 ? "há 1 ano" : `há ${anos} anos`;
}
