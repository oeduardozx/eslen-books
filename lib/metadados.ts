import path from "node:path";
import JSZip from "jszip";
import { DOMParser } from "@xmldom/xmldom";

export type Capa = { bytes: Buffer; extensao: string };

export type Metadados = {
  title?: string;
  author?: string;
  language?: string;
  publisher?: string;
  isbn?: string;
  description?: string;
  publishedAt?: string;
  totalPages?: number;
  capa?: Capa;
};

const NS_DC = "http://purl.org/dc/elements/1.1/";

function texto(doc: Document, nome: string) {
  // xmldom resolve por namespace; o fallback cobre OPF sem declaração de dc.
  const porNs = doc.getElementsByTagNameNS(NS_DC, nome);
  const el = porNs.length ? porNs[0] : doc.getElementsByTagName(`dc:${nome}`)[0];
  return el?.textContent?.trim() || undefined;
}

function acharIsbn(doc: Document) {
  const ids = doc.getElementsByTagNameNS(NS_DC, "identifier");
  for (let i = 0; i < ids.length; i++) {
    const valor = ids[i].textContent?.trim() ?? "";
    // Aceita "urn:isbn:...", "ISBN 978..." ou o número puro.
    const digitos = valor.replace(/[^0-9Xx]/g, "");
    if (/isbn/i.test(valor) || digitos.length === 13 || digitos.length === 10) {
      if (digitos.length === 13 || digitos.length === 10) return digitos;
    }
  }
  return undefined;
}

/// Localiza a capa pelo padrão do EPUB 3 (properties) ou do EPUB 2 (meta name).
function acharHrefCapa(doc: Document) {
  const itens = doc.getElementsByTagName("item");

  for (let i = 0; i < itens.length; i++) {
    if (itens[i].getAttribute("properties")?.includes("cover-image")) {
      return itens[i].getAttribute("href") ?? undefined;
    }
  }

  const metas = doc.getElementsByTagName("meta");
  for (let i = 0; i < metas.length; i++) {
    if (metas[i].getAttribute("name") === "cover") {
      const idCapa = metas[i].getAttribute("content");
      for (let j = 0; j < itens.length; j++) {
        if (itens[j].getAttribute("id") === idCapa) {
          return itens[j].getAttribute("href") ?? undefined;
        }
      }
    }
  }

  return undefined;
}

export async function lerMetadadosEpub(dados: Buffer): Promise<Metadados> {
  const zip = await JSZip.loadAsync(dados);
  const parser = new DOMParser();

  const container = await zip.file("META-INF/container.xml")?.async("string");
  if (!container) return {};

  const caminhoOpf = parser
    .parseFromString(container, "application/xml")
    .getElementsByTagName("rootfile")[0]
    ?.getAttribute("full-path");
  if (!caminhoOpf) return {};

  const opf = await zip.file(caminhoOpf)?.async("string");
  if (!opf) return {};

  const doc = parser.parseFromString(opf, "application/xml") as unknown as Document;

  const metadados: Metadados = {
    title: texto(doc, "title"),
    author: texto(doc, "creator"),
    language: texto(doc, "language"),
    publisher: texto(doc, "publisher"),
    description: texto(doc, "description"),
    publishedAt: texto(doc, "date"),
    isbn: acharIsbn(doc),
  };

  const hrefCapa = acharHrefCapa(doc);
  if (hrefCapa) {
    // href é relativo à pasta do OPF, não à raiz do zip.
    const base = path.posix.dirname(caminhoOpf);
    const caminho = path.posix.normalize(
      base === "." ? hrefCapa : `${base}/${hrefCapa}`,
    );
    const arquivo = zip.file(decodeURIComponent(caminho));

    if (arquivo) {
      metadados.capa = {
        bytes: await arquivo.async("nodebuffer"),
        extensao: path.extname(caminho).toLowerCase() || ".jpg",
      };
    }
  }

  return metadados;
}

// Metadados de PDF são lidos no navegador, não aqui: no bundle do servidor o
// pdf.js não consegue resolver o próprio worker. O cliente analisa o arquivo
// depois do envio e manda título, autor, páginas e capa de volta.
