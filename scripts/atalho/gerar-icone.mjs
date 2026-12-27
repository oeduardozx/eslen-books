// Gera o eslen.ico do atalho a partir do app/icon.svg (o mesmo ícone da aba
// do navegador). O .ico guarda cada tamanho como PNG, o que o Windows aceita
// desde o Vista; os tamanhos são os que o Explorer pede.

import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const TAMANHOS = [16, 24, 32, 48, 64, 128, 256];

const svg = await readFile(new URL("../../app/icon.svg", import.meta.url), "utf8");

// O SVG é rasterizado no tamanho que declara; sem width/height ele sai com
// 36 px e, esticado para 256, fica borrado. Por isso um carregamento por tamanho.
const pngs = await Promise.all(
  TAMANHOS.map(async (t) => {
    const imagem = await loadImage(Buffer.from(svg.replace("<svg ", `<svg width="${t}" height="${t}" `)));
    const tela = createCanvas(t, t);
    tela.getContext("2d").drawImage(imagem, 0, 0, t, t);
    return tela.toBuffer("image/png");
  }),
);

const cabecalho = Buffer.alloc(6);
cabecalho.writeUInt16LE(0, 0);
cabecalho.writeUInt16LE(1, 2); // 1 = ícone
cabecalho.writeUInt16LE(TAMANHOS.length, 4);

let posicao = 6 + 16 * TAMANHOS.length;
const entradas = TAMANHOS.map((t, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(t === 256 ? 0 : t, 0); // 0 quer dizer 256
  e.writeUInt8(t === 256 ? 0 : t, 1);
  e.writeUInt16LE(1, 4); // planos
  e.writeUInt16LE(32, 6); // bits por pixel
  e.writeUInt32LE(pngs[i].length, 8);
  e.writeUInt32LE(posicao, 12);
  posicao += pngs[i].length;
  return e;
});

await writeFile(new URL("./eslen.ico", import.meta.url), Buffer.concat([cabecalho, ...entradas, ...pngs]));
