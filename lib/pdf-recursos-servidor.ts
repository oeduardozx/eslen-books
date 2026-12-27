import path from "node:path";

/// O mesmo que `RECURSOS_PDF` (lib/pdf-recursos.ts), para o pdf.js no Node:
/// lá ele lê os recursos do disco, direto da pasta do pdfjs-dist.
export function recursosPdfServidor() {
  const pacote = path.join(process.cwd(), "node_modules", "pdfjs-dist");
  // A barra no fim tem de ser "/" (o pdf.js recusa outra), mesmo no Windows.
  const pasta = (nome: string) => `${path.join(pacote, nome)}/`;
  return {
    wasmUrl: pasta("wasm"),
    cMapUrl: pasta("cmaps"),
    cMapPacked: true,
    standardFontDataUrl: pasta("standard_fonts"),
    iccUrl: pasta("iccs"),
  };
}
