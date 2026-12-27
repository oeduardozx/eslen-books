/// Busca que ignora maiúsculas e acentos ("acao" acha "ação"), e que pinta
/// todas as ocorrências na página — o "destacar tudo" do Firefox.

/// Cada letra vira sua forma sem acento e minúscula, uma por uma, para os
/// índices do texto normalizado continuarem batendo com os do original.
export function normalizar(texto: string) {
  let saida = "";
  // Por unidade UTF-16, não por caractere: o índice precisa ser o mesmo do
  // texto original, inclusive depois de um emoji.
  for (let i = 0; i < texto.length; i++) {
    const letra = texto[i];
    const base = letra.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    saida += base.length === 1 ? base : letra;
  }
  return saida;
}

export function trechoAchado(texto: string, termo: string) {
  const alvo = normalizar(termo.trim());
  const posicao = normalizar(texto).indexOf(alvo);
  if (posicao === -1) return null;
  return texto
    .slice(Math.max(0, posicao - 50), posicao + alvo.length + 50)
    .replace(/\s+/g, " ")
    .trim();
}

/// Tira as marcas da busca anterior de uma camada de texto.
export function limparBusca(camada: HTMLElement) {
  for (const mark of camada.querySelectorAll("mark.achado")) {
    mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
  }
  camada.normalize();
}

/// Pinta o termo em todos os pedaços de texto da página. Uma ocorrência que
/// atravessa dois pedaços (o PDF às vezes corta palavras) fica sem pintura
/// — raro, e melhor do que pintar errado.
export function destacarBusca(camada: HTMLElement, termo: string | null) {
  limparBusca(camada);
  const alvo = termo ? normalizar(termo.trim()) : "";
  if (alvo.length < 2) return 0;

  let achados = 0;
  const caminhante = document.createTreeWalker(camada, NodeFilter.SHOW_TEXT);
  const nos: Text[] = [];
  while (caminhante.nextNode()) nos.push(caminhante.currentNode as Text);

  for (const no of nos) {
    const original = no.data;
    const normal = normalizar(original);
    let inicio = normal.indexOf(alvo);
    if (inicio === -1) continue;

    const pedacos = document.createDocumentFragment();
    let cursor = 0;
    while (inicio !== -1) {
      pedacos.append(original.slice(cursor, inicio));
      const mark = document.createElement("mark");
      mark.className = "achado";
      mark.textContent = original.slice(inicio, inicio + alvo.length);
      pedacos.append(mark);
      achados++;
      cursor = inicio + alvo.length;
      inicio = normal.indexOf(alvo, cursor);
    }
    pedacos.append(original.slice(cursor));
    no.replaceWith(pedacos);
  }
  return achados;
}
