/// Fotografa páginas de um PDF escaneado para a IA ler pela imagem: sem
/// texto dentro do arquivo, é o único jeito de ela saber o que está escrito.

import { RECURSOS_PDF } from "@/lib/pdf-recursos";

export type Foto = { dados: string; tipo: "image/jpeg" };

export async function fotografarPaginas(
  livro: string,
  paginas: number[],
  aoAvancar?: (feitas: number) => void,
): Promise<Foto[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const tarefa = pdfjs.getDocument({ url: `/api/livros/${livro}/arquivo`, ...RECURSOS_PDF });
  const doc = await tarefa.promise;

  const fotos: Foto[] = [];
  try {
    for (const numero of paginas) {
      const pagina = await doc.getPage(numero);
      const base = pagina.getViewport({ scale: 1 });
      // 1200px de largura: dá para ler letra de livro, e 20 fotos cabem num pedido.
      const vp = pagina.getViewport({ scale: Math.min(1200 / base.width, 2.5) });
      const tela = document.createElement("canvas");
      tela.width = Math.round(vp.width);
      tela.height = Math.round(vp.height);
      await pagina.render({ canvas: tela, viewport: vp }).promise;
      const url = tela.toDataURL("image/jpeg", 0.75);
      fotos.push({ dados: url.slice(url.indexOf(",") + 1), tipo: "image/jpeg" });
      aoAvancar?.(fotos.length);
    }
  } finally {
    await tarefa.destroy();
  }
  return fotos;
}
