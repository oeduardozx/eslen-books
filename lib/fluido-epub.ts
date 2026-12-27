import JSZip from "jszip";
import type { Bloco, Capitulo, Trecho } from "./fluido-montar";

/// Grava os capítulos refeitos do PDF como EPUB — o formato que o leitor de
/// texto da biblioteca abre, com letra, tema e margem à escolha. O EPUB é só
/// o envelope: letra, entrelinha e alinhamento ficam no <body>, de onde o
/// leitor troca pelo que a pessoa escolher; o resto é desenho de livro —
/// recuo de parágrafo, hifenização, título de capítulo centrado.

export type DadosDoLivro = {
  id: string;
  titulo: string;
  autor: string | null;
  /// "pt", "en"…
  lingua: string;
  capa: { dados: Buffer; tipo: "image/png" | "image/jpeg" } | null;
  /// As figuras recortadas do PDF, pelo nome usado nos blocos.
  figuras: Map<string, Buffer>;
  /// Páginas do PDF: o leitor mostra "pág. 45 de 216", a do livro impresso.
  paginas: number;
};

const ESTILO = `@charset "UTF-8";
html, body { margin: 0; padding: 0; }
body { line-height: 1.55; text-align: justify; font-family: Georgia, "Iowan Old Style", "Palatino Linotype", serif; }
p { margin: 0; text-indent: 1.5em; hyphens: auto; -webkit-hyphens: auto; orphans: 2; widows: 2; }
h1, h2, h3 { text-indent: 0; hyphens: none; -webkit-hyphens: none; line-height: 1.25; break-after: avoid; page-break-after: avoid; }
h1 { font-size: 1.6em; font-weight: 600; text-align: center; margin: 2.2em 0 1.4em; }
h2 { font-size: 1.25em; font-weight: 600; text-align: center; margin: 1.6em 0 1em; }
h1 + h2 { margin-top: -0.6em; font-weight: normal; font-style: italic; }
h3 { font-size: 1.05em; font-weight: 700; margin: 1.6em 0 0.5em; }
h1 + p, h2 + p, h3 + p, .cena + p, figure + p, blockquote + p, ul + p, .centro + p { text-indent: 0; }
.cena { text-align: center; text-indent: 0; margin: 1.2em 0; }
.centro { text-align: center; text-indent: 0; margin: 0.6em 0; }
blockquote { margin: 1em 0 1em 1.5em; }
blockquote p { text-indent: 0; margin: 0.4em 0; }
ul { margin: 0.8em 0 0.8em 1.2em; padding: 0; }
li { margin: 0.25em 0; text-align: left; }
figure { margin: 1.2em 0; text-align: center; text-indent: 0; }
figure img { max-width: 100%; max-height: 92vh; }
sup { font-size: 0.7em; line-height: 0; }
.notas { margin-top: 2.4em; font-size: 0.85em; }
.notas hr { border: 0; border-top: 1px solid; opacity: 0.3; width: 30%; margin: 0 0 1em; }
.notas p { text-indent: 0; margin: 0.5em 0; text-align: left; }
.capa { margin: 0; text-align: center; text-indent: 0; }
.capa img { max-width: 100%; max-height: 92vh; }
`;

const escapar = (s: string) =>
  s
    // Caractere de controle quebra o XML.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function html(trechos: Trecho[]) {
  return trechos
    .map((t) => {
      let h = escapar(t.texto);
      if (!h) return "";
      if (t.sobrescrito) h = `<sup>${h}</sup>`;
      if (t.italico) h = `<em>${h}</em>`;
      if (t.negrito) h = `<strong>${h}</strong>`;
      return h;
    })
    .join("")
    .replace(/<\/em><em>|<\/strong><strong>/g, "");
}

/// Os blocos de um arquivo em XHTML. Citações seguidas viram um bloco só;
/// itens seguidos, uma lista.
/// A página do PDF vai como atributo no primeiro bloco que começa nela
/// (`data-pagina`): atributo não muda a contagem de elementos, então os
/// grifos e a posição salva (CFI) continuam valendo quando o e-book é refeito.
function corpo(blocos: Bloco[], ids: Map<number, string>, inicio: number, paginaAntes: number) {
  const saida: string[] = [];
  let ultimaPagina = paginaAntes;
  let aberto: "ul" | "blockquote" | null = null;
  const fechar = () => {
    if (aberto) saida.push(`</${aberto}>`);
    aberto = null;
  };
  blocos.forEach((b, k) => {
    const id = ids.get(inicio + k);
    const novaPagina = b.pagina > ultimaPagina;
    if (novaPagina) ultimaPagina = b.pagina;
    const atributo = (id ? ` id="${id}"` : "") + (novaPagina ? ` data-pagina="${b.pagina}"` : "");
    const quer = b.tipo === "item" ? "ul" : b.tipo === "paragrafo" && b.estilo === "citacao" ? "blockquote" : null;
    if (quer !== aberto) {
      fechar();
      if (quer) {
        saida.push(`<${quer}>`);
        aberto = quer;
      }
    }
    switch (b.tipo) {
      case "titulo":
        saida.push(`<h${b.nivel}${atributo}>${html(b.trechos)}</h${b.nivel}>`);
        break;
      case "item":
        saida.push(`<li${atributo}>${html(b.trechos)}</li>`);
        break;
      case "cena":
        saida.push(`<p class="cena"${atributo}>⁂</p>`);
        break;
      case "figura": {
        const largura = Math.round(Math.min(100, Math.max(30, b.largura * 130)));
        saida.push(
          `<figure${atributo}><img src="../imagens/${b.arquivo}" alt="" style="width: ${largura}%"/></figure>`,
        );
        break;
      }
      case "paragrafo": {
        const classe = b.estilo === "centro" ? ` class="centro"` : "";
        saida.push(`<p${classe}${atributo}>${html(b.trechos)}</p>`);
        break;
      }
    }
  });
  fechar();
  return saida.join("\n");
}

const tamanhoDe = (b: Bloco) => ("trechos" in b ? b.trechos.reduce((s, t) => s + t.texto.length, 0) : 400);

/// Capítulo grande demais pesa no leitor (o epub.js diagrama o arquivo
/// inteiro de uma vez): passa de ~80 mil letras, vira mais de um arquivo.
const POR_ARQUIVO = 80_000;

function xhtml(titulo: string, lingua: string, conteudo: string, corpoAtributos = "") {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lingua}" xml:lang="${lingua}">
<head>
<meta charset="UTF-8"/>
<title>${escapar(titulo)}</title>
<link rel="stylesheet" type="text/css" href="../estilo.css"/>
</head>
<body${corpoAtributos}>
${conteudo}
</body>
</html>
`;
}

export async function montarEpub(capitulos: Capitulo[], livro: DadosDoLivro) {
  const zip = new JSZip();
  // O mimetype vem primeiro e sem compressão: é assim que se reconhece um EPUB.
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`,
  );
  zip.file("OEBPS/estilo.css", ESTILO);

  const manifesto: string[] = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="estilo" href="estilo.css" media-type="text/css"/>`,
  ];
  const espinha: string[] = [];
  type Entrada = { titulo: string; href: string; filhos: { titulo: string; href: string }[] };
  const sumario: Entrada[] = [];

  if (livro.capa) {
    const ext = livro.capa.tipo === "image/png" ? "png" : "jpg";
    zip.file(`OEBPS/imagens/capa.${ext}`, livro.capa.dados);
    manifesto.push(
      `<item id="capa-imagem" href="imagens/capa.${ext}" media-type="${livro.capa.tipo}" properties="cover-image"/>`,
      `<item id="capa" href="texto/capa.xhtml" media-type="application/xhtml+xml"/>`,
    );
    zip.file(
      "OEBPS/texto/capa.xhtml",
      xhtml(livro.titulo, livro.lingua, `<div class="capa"><img src="../imagens/capa.${ext}" alt="${escapar(livro.titulo)}"/></div>`),
    );
    espinha.push(`<itemref idref="capa" linear="yes"/>`);
  }

  for (const [nome, dados] of livro.figuras) {
    zip.file(`OEBPS/imagens/${nome}`, dados);
    manifesto.push(
      `<item id="img-${nome.replace(/\W/g, "-")}" href="imagens/${nome}" media-type="image/jpeg"/>`,
    );
  }

  let numero = 0;
  capitulos.forEach((cap, c) => {
    // Seções do sumário viram âncoras nos blocos.
    const ids = new Map<number, string>();
    cap.secoes.forEach((s, k) => ids.set(s.bloco, `s${c + 1}-${k + 1}`));

    // Partes de até POR_ARQUIVO letras, cortadas entre blocos.
    const partes: { inicio: number; blocos: Bloco[] }[] = [{ inicio: 0, blocos: [] }];
    let tamanho = 0;
    cap.blocos.forEach((b, i) => {
      if (tamanho > POR_ARQUIVO && b.tipo !== "titulo") {
        partes.push({ inicio: i, blocos: [] });
        tamanho = 0;
      }
      partes.at(-1)!.blocos.push(b);
      tamanho += tamanhoDe(b);
    });

    const arquivoDoBloco = new Map<number, string>();
    const hrefs: string[] = [];
    partes.forEach((parte, k) => {
      numero++;
      const nome = `cap${String(numero).padStart(3, "0")}.xhtml`;
      hrefs.push(`texto/${nome}`);
      parte.blocos.forEach((_, i) => arquivoDoBloco.set(parte.inicio + i, `texto/${nome}`));
      // A página em que o arquivo começa: a do primeiro bloco (que pode ter
      // vindo de uma página anterior, no meio de um parágrafo).
      const primeira = parte.blocos[0]?.pagina ?? 1;
      let conteudo = corpo(parte.blocos, ids, parte.inicio, primeira);
      if (k === partes.length - 1 && cap.notas.length) {
        conteudo += `\n<section class="notas" epub:type="footnotes"><hr/>\n${cap.notas
          .map((n) => ("trechos" in n ? `<p>${html(n.trechos)}</p>` : ""))
          .join("\n")}\n</section>`;
      }
      zip.file(
        `OEBPS/texto/${nome}`,
        xhtml(
          cap.titulo || livro.titulo,
          livro.lingua,
          `<section epub:type="chapter">\n${conteudo}\n</section>`,
          ` data-pagina="${primeira}" data-paginas="${livro.paginas}"`,
        ),
      );
      manifesto.push(`<item id="c${numero}" href="texto/${nome}" media-type="application/xhtml+xml"/>`);
      espinha.push(`<itemref idref="c${numero}"/>`);
    });

    sumario.push({
      titulo: cap.titulo || livro.titulo,
      href: hrefs[0],
      filhos: cap.secoes.map((s, k) => ({
        titulo: s.titulo,
        href: `${arquivoDoBloco.get(s.bloco) ?? hrefs[0]}#s${c + 1}-${k + 1}`,
      })),
    });
  });

  const lista = (itens: { titulo: string; href: string; filhos?: { titulo: string; href: string }[] }[]): string =>
    `<ol>\n${itens
      .map(
        (e) =>
          `<li><a href="${e.href}">${escapar(e.titulo)}</a>${e.filhos?.length ? lista(e.filhos) : ""}</li>`,
      )
      .join("\n")}\n</ol>`;
  zip.file(
    "OEBPS/nav.xhtml",
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${livro.lingua}" xml:lang="${livro.lingua}">
<head><meta charset="UTF-8"/><title>Sumário</title></head>
<body>
<nav epub:type="toc" id="toc"><h1>Sumário</h1>
${lista(sumario)}
</nav>
</body>
</html>
`,
  );

  let ordem = 0;
  const pontos = (itens: { titulo: string; href: string; filhos?: { titulo: string; href: string }[] }[]): string =>
    itens
      .map((e) => {
        ordem++;
        return `<navPoint id="p${ordem}" playOrder="${ordem}"><navLabel><text>${escapar(e.titulo)}</text></navLabel><content src="${e.href}"/>${e.filhos?.length ? pontos(e.filhos) : ""}</navPoint>`;
      })
      .join("\n");
  zip.file(
    "OEBPS/toc.ncx",
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="urn:eslen:${livro.id}"/></head>
<docTitle><text>${escapar(livro.titulo)}</text></docTitle>
<navMap>
${pontos(sumario)}
</navMap>
</ncx>
`,
  );

  const agora = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${livro.lingua}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:eslen:${livro.id}</dc:identifier>
<dc:title>${escapar(livro.titulo)}</dc:title>
${livro.autor ? `<dc:creator>${escapar(livro.autor)}</dc:creator>` : ""}
<dc:language>${livro.lingua}</dc:language>
<meta property="dcterms:modified">${agora}</meta>
${livro.capa ? `<meta name="cover" content="capa-imagem"/>` : ""}
</metadata>
<manifest>
${manifesto.join("\n")}
</manifest>
<spine toc="ncx">
${espinha.join("\n")}
</spine>
</package>
`,
  );

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    mimeType: "application/epub+zip",
  });
}
