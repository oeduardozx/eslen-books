import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { conteudoDoOcr, type LinhaOcr } from "./pdf/ocr";
import { prepararSelecao } from "./pdf/selecao";

type Pdfjs = typeof import("pdfjs-dist");

export type PaginaRenderizada = {
  cancelar: () => void;
  largura: number;
  altura: number;
};

/// Número da renderização mais recente de cada canvas. Duas renderizações da
/// mesma página podem se cruzar (zoom seguido de rolagem, por exemplo); só a
/// última pode pintar. Pintar as duas no mesmo canvas aplicava a
/// transformação do PDF duas vezes e a página saía de cabeça para baixo.
const vez = new WeakMap<HTMLCanvasElement, number>();

/// Desenha uma página e monta a camada de texto por cima dela.
/// A camada de texto é o que torna o PDF selecionável — sem ela não há grifo.
///
/// O desenho acontece num canvas fora da tela e só é copiado para o visível
/// no fim: durante o zoom, a página antiga continua esticada no lugar em vez
/// de piscar em branco até a nova chegar.
export async function renderizarPagina({
  pdfjs,
  doc,
  numero,
  caixa,
  canvas,
  texto,
  escala,
  ocr,
}: {
  pdfjs: Pdfjs;
  doc: PDFDocumentProxy;
  numero: number;
  caixa: HTMLElement;
  canvas: HTMLCanvasElement;
  texto: HTMLDivElement;
  escala: number;
  /// Linhas lidas pelo OCR: com elas, a camada de texto sai do OCR e não do
  /// texto (embaralhado ou ausente) do PDF.
  ocr?: LinhaOcr[];
}): Promise<PaginaRenderizada> {
  const minhaVez = (vez.get(canvas) ?? 0) + 1;
  vez.set(canvas, minhaVez);
  const ultima = () => vez.get(canvas) === minhaVez;

  let tarefa: RenderTask | null = null;
  let camada: { cancel: () => void } | null = null;
  const cancelar = () => {
    tarefa?.cancel();
    camada?.cancel();
    tarefa = null;
    camada = null;
  };

  const page = await doc.getPage(numero);
  const viewport = page.getViewport({ scale: escala });
  const resultado = { cancelar, largura: viewport.width, altura: viewport.height };
  if (!ultima()) return resultado;

  const dpr = window.devicePixelRatio || 1;
  const viewportNitido = page.getViewport({ scale: escala * dpr });

  const fora = document.createElement("canvas");
  fora.width = viewportNitido.width;
  fora.height = viewportNitido.height;
  tarefa = page.render({ canvas: fora, viewport: viewportNitido });

  try {
    await tarefa.promise;
  } catch (e) {
    // Cancelamento é esperado ao virar página ou rolar depressa.
    if ((e as { name?: string })?.name !== "RenderingCancelledException") {
      throw e;
    }
    return resultado;
  }
  if (!ultima()) return resultado;

  caixa.style.width = `${viewport.width}px`;
  caixa.style.height = `${viewport.height}px`;
  // A CSS da camada de texto dimensiona cada palavra a partir daqui.
  caixa.style.setProperty("--total-scale-factor", String(escala));

  // Trocar o tamanho zera o canvas; logo em seguida a cópia o preenche, no
  // mesmo quadro — não dá tempo de aparecer vazio.
  canvas.width = fora.width;
  canvas.height = fora.height;
  canvas.getContext("2d")?.drawImage(fora, 0, 0);

  texto.replaceChildren();
  pdfjs.setLayerDimensions(texto, viewport);

  camada = new pdfjs.TextLayer({
    textContentSource: ocr?.length
      ? conteudoDoOcr(ocr, viewport.rawDims as Parameters<typeof conteudoDoOcr>[1])
      : page.streamTextContent(),
    container: texto,
    viewport,
  });
  await (camada as unknown as { render: () => Promise<void> }).render();
  if (ultima()) prepararSelecao(texto);

  return resultado;
}

/// Proporção da primeira página, usada para reservar altura das páginas ainda
/// não desenhadas no modo rolagem. PDFs com páginas de tamanhos diferentes se
/// ajustam sozinhos assim que cada uma é desenhada.
export async function proporcaoDaPagina(doc: PDFDocumentProxy, numero = 1) {
  const page = await doc.getPage(numero);
  const v = page.getViewport({ scale: 1 });
  return { largura: v.width, altura: v.height };
}
