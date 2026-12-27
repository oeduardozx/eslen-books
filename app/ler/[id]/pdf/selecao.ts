/// Seleção de texto certeira no PDF, portada do leitor do Firefox
/// (`TextLayerBuilder` do pdf.js).
///
/// A camada de texto é feita de pedaços posicionados em cima do desenho da
/// página, com vão entre eles. No Chrome, quando o mouse passa por um vão, a
/// seleção pula até o fim da página. O truque do pdf.js: um elemento
/// `endOfContent` que, durante a seleção, cobre a página e é mudado de lugar
/// para logo depois (ou antes) do pedaço onde a seleção está — assim o pulo
/// fica, no máximo, do tamanho de um pedaço.

/// Cada camada de texto e o seu `endOfContent`.
const camadas = new Map<HTMLElement, HTMLElement>();
let ligado = false;

function soltar(fim: HTMLElement, camada: HTMLElement) {
  camada.append(fim);
  fim.style.width = "";
  fim.style.height = "";
  camada.classList.remove("selecting");
}

function soltarTodas() {
  for (const [camada, fim] of camadas) {
    if (!camada.isConnected) camadas.delete(camada);
    else soltar(fim, camada);
  }
}

/// Chamar depois de cada renderização da camada de texto: ela é esvaziada a
/// cada zoom, e o `endOfContent` vai junto.
export function prepararSelecao(camada: HTMLDivElement) {
  const fim = document.createElement("div");
  fim.className = "endOfContent";
  camada.append(fim);
  camadas.set(camada, fim);

  if (!camada.dataset.selecao) {
    camada.dataset.selecao = "1";
    camada.addEventListener("mousedown", () => camada.classList.add("selecting"));
  }
  ligarUmaVez();
}

function ligarUmaVez() {
  if (ligado) return;
  ligado = true;

  const firefox = /firefox/i.test(navigator.userAgent);
  let apertado = false;
  let anterior: Range | null = null;

  document.addEventListener("pointerdown", () => {
    apertado = true;
  });
  document.addEventListener("pointerup", () => {
    apertado = false;
    soltarTodas();
  });
  window.addEventListener("blur", () => {
    apertado = false;
    soltarTodas();
  });
  document.addEventListener("keyup", () => {
    if (!apertado) soltarTodas();
  });

  document.addEventListener("selectionchange", () => {
    const selecao = document.getSelection();
    if (!selecao || selecao.rangeCount === 0) {
      soltarTodas();
      return;
    }

    // Camadas tocadas pela seleção ficam em modo "selecionando".
    const ativas = new Set<HTMLElement>();
    for (let i = 0; i < selecao.rangeCount; i++) {
      const range = selecao.getRangeAt(i);
      for (const camada of camadas.keys()) {
        if (!ativas.has(camada) && range.intersectsNode(camada)) ativas.add(camada);
      }
    }
    for (const [camada, fim] of camadas) {
      if (!camada.isConnected) camadas.delete(camada);
      else if (ativas.has(camada)) camada.classList.add("selecting");
      else soltar(fim, camada);
    }

    // O Firefox já seleciona direito; o resto precisa do `endOfContent`
    // andando junto com a ponta da seleção.
    if (firefox) return;

    const range = selecao.getRangeAt(0);
    const mexeNoComeco =
      anterior !== null &&
      (range.compareBoundaryPoints(Range.END_TO_END, anterior) === 0 ||
        range.compareBoundaryPoints(Range.START_TO_END, anterior) === 0);

    let ancora: Node | null = mexeNoComeco ? range.startContainer : range.endContainer;
    if (ancora?.nodeType === Node.TEXT_NODE) ancora = ancora.parentNode;
    if (!mexeNoComeco && range.endOffset === 0 && ancora) {
      do {
        while (ancora && !ancora.previousSibling) ancora = ancora.parentNode;
        ancora = ancora?.previousSibling ?? null;
      } while (ancora && !ancora.childNodes.length);
    }

    const elemento = ancora as HTMLElement | null;
    const camada = elemento?.parentElement?.closest<HTMLElement>(".textLayer");
    const fim = camada ? camadas.get(camada) : undefined;
    if (camada && fim && elemento?.parentElement) {
      fim.style.width = camada.style.width;
      fim.style.height = camada.style.height;
      elemento.parentElement.insertBefore(
        fim,
        mexeNoComeco ? elemento : elemento.nextSibling,
      );
    }

    anterior = range.cloneRange();
  });
}
