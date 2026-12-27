"use client";

import { useEffect, useState } from "react";
import { corDe } from "./CapaGerada";

/// Um livro terminado, desenhado como lombada na estante da meta ou como
/// tijolinho no gráfico por mês.
///
/// A cor é a média da capa, puxada para um tom de lombada: nem clara a ponto
/// de sumir no papel, nem escura a ponto de virar mancha. Sem capa, sai do
/// mesmo hash da capa gerada — o livro tem a mesma cor em toda parte.

const cache = new Map<string, Promise<string | null>>();

function corDaCapa(id: string): Promise<string | null> {
  let promessa = cache.get(id);
  if (!promessa) {
    promessa = new Promise((resolver) => {
      const img = new Image();
      img.onload = () => {
        const lado = 12;
        const tela = document.createElement("canvas");
        tela.width = lado;
        tela.height = lado;
        const ctx = tela.getContext("2d");
        if (!ctx) return resolver(null);
        ctx.drawImage(img, 0, 0, lado, lado);
        const { data } = ctx.getImageData(0, 0, lado, lado);
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const n = data.length / 4;
        resolver(tomDeLombada(r / n, g / n, b / n));
      };
      img.onerror = () => resolver(null);
      img.src = `/api/livros/${id}/capa`;
    });
    cache.set(id, promessa);
  }
  return promessa;
}

function hexParaRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/// Leva qualquer cor para a faixa de lombada: luminosidade entre 38% e 58%,
/// e um mínimo de saturação para capa quase cinza não virar concreto.
function tomDeLombada(r: number, g: number, b: number) {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const sat = s < 0.06 ? s : Math.max(s, 0.28);
  const luz = Math.min(Math.max(l, 0.38), 0.58);
  return `hsl(${Math.round(h)} ${Math.round(sat * 100)}% ${Math.round(luz * 100)}%)`;
}

export default function Lombada({
  id,
  titulo,
  temCapa,
  paginas,
  forma,
}: {
  id: string;
  titulo: string;
  temCapa: boolean;
  paginas: number | null;
  forma: "lombada" | "tijolo";
}) {
  const [cor, setCor] = useState(() => tomDeLombada(...hexParaRgb(corDe(id))));

  useEffect(() => {
    if (!temCapa) return;
    let vivo = true;
    corDaCapa(id).then((c) => {
      if (vivo && c) setCor(c);
    });
    return () => {
      vivo = false;
    };
  }, [id, temCapa]);

  if (forma === "tijolo") {
    return (
      <span
        title={titulo}
        className="block h-[9px] w-[18px] rounded-[2px] transition-[background-color] duration-300"
        style={{ background: cor }}
      />
    );
  }

  // Livro grosso, lombada grossa e mais alta — a estante mostra o peso do
  // que foi lido, não só a quantidade.
  const peso = paginas ? Math.min(Math.max((paginas - 80) / 500, 0), 1) : 0.4;

  return (
    <span
      title={titulo}
      className="relative block rounded-[2px_2px_1px_1px] transition-[background-color] duration-300 after:absolute after:inset-x-[3px] after:top-2 after:h-0.5 after:bg-white/55"
      style={{
        background: cor,
        width: `${14 + peso * 10}px`,
        height: `${44 + peso * 18}px`,
      }}
    />
  );
}
