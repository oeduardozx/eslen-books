/// Onde o leitor está num livro, calculado do mesmo jeito na grade e no painel.
///
/// O PDF guarda o número da página; o EPUB guarda um CFI, que não vira
/// página — ali a posição é estimada a partir da porcentagem.

export type Posicionavel = {
  format: string;
  location: string | null;
  percent: number;
  totalPages: number | null;
  status: string;
};

export function posicao(livro: Posicionavel) {
  // Piso de 1%: menos que isso arredondaria para zero e a barra sumiria num
  // livro que já foi começado.
  const porcentagem =
    livro.percent > 0 ? Math.max(1, Math.round(livro.percent * 100)) : 0;

  const total = livro.totalPages ?? 0;
  const daLocalizacao =
    livro.format === "PDF" && livro.location ? Number(livro.location) : NaN;
  const pagina = Number.isFinite(daLocalizacao)
    ? Math.min(Math.max(daLocalizacao, 0), total || daLocalizacao)
    : total > 0 && livro.percent > 0
      ? Math.min(Math.max(1, Math.round(livro.percent * total)), total)
      : 0;

  const concluido = livro.status === "lido";
  const emLeitura = !concluido && porcentagem > 0;

  // Página lida de total, em vez de porcentagem: é assim que se sabe onde se
  // está num livro de papel.
  const meta = concluido
    ? "Concluído"
    : total > 0
      ? pagina > 0
        ? `${pagina} de ${total} págs`
        : `${total} págs`
      : porcentagem > 0
        ? `${porcentagem}% lido`
        : "não lido";

  return { porcentagem, total, pagina, concluido, emLeitura, meta };
}
