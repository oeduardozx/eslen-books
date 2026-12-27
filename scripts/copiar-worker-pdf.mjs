// O leitor de PDF carrega o worker de /pdf.worker.min.mjs, e os recursos que
// o pdf.js busca à parte de /pdfjs/ (ver lib/pdf-recursos.ts); esta cópia
// mantém tudo em public/ na mesma versão do pdfjs-dist instalado.
import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pacote = path.dirname(require.resolve("pdfjs-dist/package.json"));

await mkdir("public", { recursive: true });
await copyFile(path.join(pacote, "build", "pdf.worker.min.mjs"), path.join("public", "pdf.worker.min.mjs"));

// Os decodificadores em WebAssembly (JBIG2 e JPEG 2000: sem eles, página
// escaneada sai branca), os CMaps, as fontes padrão e os perfis de cor.
await rm(path.join("public", "pdfjs"), { recursive: true, force: true });
for (const pasta of ["wasm", "cmaps", "standard_fonts", "iccs"]) {
  await cp(path.join(pacote, pasta), path.join("public", "pdfjs", pasta), { recursive: true });
}
console.log("Worker e recursos do pdf.js copiados para public/");
