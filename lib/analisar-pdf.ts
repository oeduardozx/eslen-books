/// Roda no navegador: o pdf.js do servidor não resolve o próprio worker.
/// Lê título, autor e número de páginas e gera a capa a partir da página 1.

import { RECURSOS_PDF } from "./pdf-recursos";

const LARGURA_CAPA = 400;

export async function analisarPdf(
  id: string,
  arquivo: File,
  podeSobrescreverTitulo: boolean,
) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const carregamento = pdfjs.getDocument({
    data: new Uint8Array(await arquivo.arrayBuffer()),
    ...RECURSOS_PDF,
  });
  const doc = await carregamento.promise;

  try {
    const { info } = (await doc.getMetadata()) as unknown as {
      info?: Record<string, unknown>;
    };
    const str = (chave: string) => {
      const valor = info?.[chave];
      return typeof valor === "string" && valor.trim()
        ? valor.trim()
        : undefined;
    };

    const patch: Record<string, unknown> = { totalPages: doc.numPages };
    const titulo = str("Title");
    const autor = str("Author");
    if (titulo && podeSobrescreverTitulo) patch.title = titulo;
    if (autor) patch.author = autor;

    await fetch(`/api/livros/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });

    await gerarCapa(id, doc, false);
  } finally {
    await carregamento.destroy();
  }
}

/// Refaz a capa a partir da página 1 de um PDF que já está na biblioteca.
///
/// É o mesmo desenho do envio, só que busca o arquivo na rota do livro e
/// substitui a capa que houver — serve para corrigir uma capa ruim pela
/// ficha do livro.
export async function refazerCapaDoPdf(id: string) {
  const resposta = await fetch(`/api/livros/${id}/arquivo`);
  if (!resposta.ok) throw new Error("Não foi possível abrir o PDF.");

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const carregamento = pdfjs.getDocument({
    data: new Uint8Array(await resposta.arrayBuffer()),
    ...RECURSOS_PDF,
  });
  const doc = await carregamento.promise;

  try {
    await gerarCapa(id, doc, true);
  } finally {
    await carregamento.destroy();
  }
}

async function gerarCapa(
  id: string,
  doc: Awaited<ReturnType<typeof import("pdfjs-dist").getDocument>["promise"]>,
  substituir: boolean,
) {
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  // Canvas próprio, fora da tela e sem devicePixelRatio: a capa sai sempre
  // com a mesma largura, independente da tela de quem gerou.
  const viewport = page.getViewport({ scale: LARGURA_CAPA / base.width });

  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvas, viewport }).promise;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Não foi possível desenhar a página 1.");

  const r = await fetch(
    `/api/livros/${id}/capa${substituir ? "?substituir=1" : ""}`,
    {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: blob,
    },
  );
  if (!r.ok) throw new Error("Não foi possível gravar a capa.");
}
