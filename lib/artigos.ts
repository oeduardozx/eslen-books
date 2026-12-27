/// O texto corrido de um artigo em Markdown, sem a marcação: para o trecho
/// do cartão e para contar palavras.
export function textoPuro(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*>\s?\[![^\]]*\][^\n]*/gm, "")
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.|\|)\s?/gm, "")
    .replace(/^\s*\[[ x]\]\s/gim, "")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|==|\+\+|~~|\*|_|`)/g, "")
    .replace(/\|/g, " ")
    .replace(/^-{3,}$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function contarPalavras(texto: string) {
  return texto ? texto.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length : 0;
}

/// O que o cartão do artigo mostra: começo do texto e tamanho.
export function resumoDoArtigo(conteudo: string) {
  const texto = textoPuro(conteudo);
  return {
    trecho: texto.length > 220 ? `${texto.slice(0, 220).replace(/\s+\S*$/, "")}…` : texto,
    palavras: contarPalavras(texto),
  };
}
