// Gera um EPUB e um PDF pequenos e válidos para testar upload e leitor.
// Uso: node scripts/gerar-fixtures.mjs <pasta-destino>

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import JSZip from "jszip";

/* ------------- PNG mínimo, para servir de capa ------------- */

function crc32(buf) {
  let c,
    tabela = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const byte of buf) crc = tabela[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "latin1"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

function gerarPng(largura, altura, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const linhas = [];
  for (let y = 0; y < altura; y++) {
    const linha = Buffer.alloc(1 + largura * 3);
    // Borda mais escura, para a capa não ser um retângulo chapado.
    const borda = y < 8 || y >= altura - 8;
    for (let x = 0; x < largura; x++) {
      const nasBordas = borda || x < 8 || x >= largura - 8;
      linha[1 + x * 3] = nasBordas ? r >> 1 : r;
      linha[2 + x * 3] = nasBordas ? g >> 1 : g;
      linha[3 + x * 3] = nasBordas ? b >> 1 : b;
    }
    linhas.push(linha);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(linhas))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const destino = process.argv[2] ?? ".fixtures";
await mkdir(destino, { recursive: true });

/* ---------------- EPUB ---------------- */

const capitulos = [
  {
    arquivo: "cap1.xhtml",
    titulo: "Primeiro capítulo",
    corpo:
      "Era uma vez uma biblioteca que cabia inteira dentro de um computador. " +
      "Cada livro guardava sua própria página, e nenhuma delas se perdia.",
  },
  {
    arquivo: "cap2.xhtml",
    titulo: "Segundo capítulo",
    corpo:
      "No segundo capítulo, o leitor descobriu que podia voltar exatamente " +
      "onde havia parado, mesmo depois de fechar tudo.",
  },
];

const zip = new JSZip();

// O mimetype precisa ser a primeira entrada e sem compressão.
zip.file("mimetype", "application/epub+zip", { compression: "STORE" });

zip.file(
  "META-INF/container.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/livro.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
);

for (const cap of capitulos) {
  zip.file(
    `OEBPS/${cap.arquivo}`,
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="pt-BR">
  <head><title>${cap.titulo}</title></head>
  <body><h1>${cap.titulo}</h1><p>${cap.corpo}</p></body>
</html>`,
  );
}

zip.file("OEBPS/capa.png", gerarPng(240, 360, [138, 90, 43]));

zip.file(
  "OEBPS/livro.opf",
  `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">urn:uuid:teste-biblioteca-digital</dc:identifier>
    <dc:title>Livro de Teste</dc:title>
    <dc:creator>Autora de Teste</dc:creator>
    <dc:language>pt-BR</dc:language>
    <dc:publisher>Editora de Teste</dc:publisher>
    <dc:date>2026-01-01</dc:date>
    <dc:description>Um EPUB pequeno e válido, usado para testar a plataforma.</dc:description>
    <dc:identifier>urn:isbn:9781234567897</dc:identifier>
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="capa" href="capa.png" media-type="image/png" properties="cover-image"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${capitulos
  .map(
    (c, i) =>
      `    <item id="c${i + 1}" href="${c.arquivo}" media-type="application/xhtml+xml"/>`,
  )
  .join("\n")}
  </manifest>
  <spine>
${capitulos.map((_, i) => `    <itemref idref="c${i + 1}"/>`).join("\n")}
  </spine>
</package>`,
);

zip.file(
  "OEBPS/nav.xhtml",
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="pt-BR">
  <head><title>Sumário</title></head>
  <body>
    <nav epub:type="toc"><ol>
${capitulos
  .map((c) => `      <li><a href="${c.arquivo}">${c.titulo}</a></li>`)
  .join("\n")}
    </ol></nav>
  </body>
</html>`,
);

const epub = await zip.generateAsync({ type: "nodebuffer", mimeType: "application/epub+zip" });
await writeFile(path.join(destino, "livro-de-teste.epub"), epub);

/* ---------------- PDF ---------------- */

function montarPdf(paginas) {
  const objetos = [];
  const idsPaginas = paginas.map((_, i) => 3 + i * 2);

  objetos[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objetos[2] = `<< /Type /Pages /Kids [${idsPaginas
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${paginas.length} >>`;

  paginas.forEach((texto, i) => {
    const idPagina = idsPaginas[i];
    const idConteudo = idPagina + 1;
    const fluxo = `BT /F1 22 Tf 72 700 Td (${texto}) Tj ET`;

    objetos[idPagina] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 ${idsPaginas.length * 2 + 3} 0 R >> >> ` +
      `/Contents ${idConteudo} 0 R >>`;
    objetos[idConteudo] =
      `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`;
  });

  objetos[idsPaginas.length * 2 + 3] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  // Monta o corpo guardando o deslocamento de cada objeto para a xref.
  let pdf = "%PDF-1.4\n";
  const deslocamentos = [];

  for (let i = 1; i < objetos.length; i++) {
    if (!objetos[i]) continue;
    deslocamentos[i] = pdf.length;
    pdf += `${i} 0 obj\n${objetos[i]}\nendobj\n`;
  }

  const inicioXref = pdf.length;
  const total = objetos.length;

  pdf += `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) {
    pdf += deslocamentos[i]
      ? `${String(deslocamentos[i]).padStart(10, "0")} 00000 n \n`
      : "0000000000 65535 f \n";
  }

  pdf += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

await writeFile(
  path.join(destino, "livro-de-teste.pdf"),
  montarPdf(["Pagina um do livro de teste", "Pagina dois do livro de teste"]),
);

console.log(`Fixtures gerados em ${path.resolve(destino)}`);
