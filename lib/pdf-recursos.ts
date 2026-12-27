/// Onde o pdf.js do navegador acha o que não vem no arquivo principal: os
/// decodificadores em WebAssembly (JBIG2 e JPEG 2000 — sem eles, a página
/// escaneada sai branca), os CMaps, as fontes padrão do PDF e os perfis de
/// cor. Copiados para public/pdfjs/ por scripts/copiar-worker-pdf.mjs.
/// No servidor, o equivalente é `recursosPdfServidor` (lib/pdf-recursos-servidor.ts).
export const RECURSOS_PDF = {
  wasmUrl: "/pdfjs/wasm/",
  cMapUrl: "/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  iccUrl: "/pdfjs/iccs/",
};
