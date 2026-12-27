/// O Vocabulário (como o do Kindle): cada palavra consultada no dicionário
/// fica guardada com a frase em que apareceu.

export type Vocabulo = {
  id: string;
  palavra: string;
  frase: string | null;
  location: string | null;
  definicao: string | null;
  cartaoId: string | null;
};

export function guardarPalavra(
  livroId: string,
  dados: { palavra: string; frase?: string | null; location?: string | null; definicao?: string | null },
) {
  return fetch(`/api/livros/${livroId}/vocabulario`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  }).catch(() => {});
}

/// A frase em volta da seleção: do fim da frase anterior ao fim desta, dentro
/// do parágrafo. Corta em 400 letras, para frase sem ponto nenhum.
export function fraseDaSelecao(range: Range) {
  const inicio = range.startContainer;
  const bloco =
    (inicio.nodeType === 1 ? (inicio as Element) : inicio.parentElement)?.closest(
      "p, li, blockquote, h1, h2, h3, h4, dd, td, div",
    ) ?? inicio.parentElement;
  if (!bloco) return null;
  const texto = bloco.textContent ?? "";
  const antes = range.startContainer.ownerDocument?.createRange();
  if (!antes) return null;
  antes.setStart(bloco, 0);
  antes.setEnd(range.startContainer, range.startOffset);
  const posicao = antes.toString().length;

  const corte = /[.!?…]["”»’)]?\s/g;
  let comeco = 0;
  let fim = texto.length;
  for (const m of texto.matchAll(corte)) {
    const depois = (m.index ?? 0) + m[0].length;
    if (depois <= posicao) comeco = depois;
    else {
      fim = depois;
      break;
    }
  }
  const frase = texto.slice(comeco, fim).replace(/\s+/g, " ").trim();
  return frase.length > 400 ? `${frase.slice(0, 400)}…` : frase || null;
}
