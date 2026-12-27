"use client";

import { ChevronLeft, ChevronRight, CornerUpLeft, X } from "lucide-react";
import { useState } from "react";

/// A parte de baixo do leitor: uma pílula com anterior/próxima, onde você
/// está e o tempo que falta no capítulo; embaixo dela, a barra de progresso,
/// que também serve para folhear — arrastar mostra para onde vai, soltar
/// leva até lá, e um "voltar" traz de volta ao ponto de antes (o Page Flip
/// do Kindle).
export default function Rodape({
  visivel,
  segurar,
  rotulo,
  detalhe,
  anterior,
  proxima,
  podeAnterior,
  podeProxima,
  folhear,
  retorno,
  aoTrocar,
}: {
  visivel: boolean;
  segurar: { onMouseEnter: () => void; onMouseLeave: () => void };
  rotulo: string;
  detalhe?: string | null;
  anterior: () => void;
  proxima: () => void;
  podeAnterior: boolean;
  podeProxima: boolean;
  folhear: {
    min: number;
    max: number;
    valor: number;
    /// O que mostrar enquanto arrasta: "pág. 80", "42%".
    previa: (v: number) => string;
    aoSoltar: (v: number) => void;
  } | null;
  retorno: { rotulo: string; voltar: () => void; dispensar: () => void } | null;
  /// Toque no meio da pílula troca o que ela mostra (tempo no capítulo, no
  /// livro, página…).
  aoTrocar?: () => void;
}) {
  const [arrastando, setArrastando] = useState<number | null>(null);

  const valor = arrastando ?? folhear?.valor ?? 0;
  const feito = folhear
    ? ((valor - folhear.min) / Math.max(folhear.max - folhear.min, 1)) * 100
    : 0;

  function soltar() {
    if (arrastando !== null && folhear) folhear.aoSoltar(arrastando);
    setArrastando(null);
  }

  return (
    <footer
      {...segurar}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center"
    >
      <div
        data-escondida={!visivel}
        style={{ transform: visivel ? "none" : "translateY(12px)" }}
        className="leitor-barra mb-1.5 flex items-center gap-2"
      >
        {retorno && (
          <span className="pointer-events-auto flex items-center rounded-full bg-(--l-pilula) text-[12px] text-white shadow-lg">
            <button
              type="button"
              onClick={retorno.voltar}
              className="flex h-8 items-center gap-1.5 rounded-l-full pr-1 pl-3 hover:bg-white/10"
            >
              <CornerUpLeft className="size-3.5" aria-hidden="true" />
              {retorno.rotulo}
            </button>
            <button
              type="button"
              onClick={retorno.dispensar}
              aria-label="Ficar aqui"
              title="Ficar aqui"
              className="flex h-8 w-7 items-center justify-center rounded-r-full hover:bg-white/10"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        )}

        <div className="pointer-events-auto flex items-center rounded-full bg-(--l-pilula) px-1 text-[12px] text-white shadow-lg">
          <button
            type="button"
            onClick={anterior}
            disabled={!podeAnterior}
            aria-label="Página anterior"
            className="flex size-8 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          {aoTrocar ? (
            <button
              type="button"
              onClick={aoTrocar}
              title="Trocar o que aparece aqui"
              className="rounded-full px-2 py-1 whitespace-nowrap tabular-nums hover:bg-white/10"
              aria-live="polite"
            >
              {rotulo}
              {detalhe && <span className="text-white/75"> · {detalhe}</span>}
            </button>
          ) : (
            <span className="px-2 whitespace-nowrap tabular-nums" aria-live="polite">
              {rotulo}
              {detalhe && <span className="text-white/75"> · {detalhe}</span>}
            </span>
          )}
          <button
            type="button"
            onClick={proxima}
            disabled={!podeProxima}
            aria-label="Próxima página"
            className="flex size-8 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {folhear && (
        <div className="pointer-events-auto relative w-full px-3">
          {arrastando !== null && (
            <span
              className="absolute bottom-6 -translate-x-1/2 rounded-md bg-(--l-pilula) px-2 py-1 text-[12px] whitespace-nowrap text-white shadow-lg"
              style={{ left: `calc(12px + (100% - 24px) * ${feito / 100})` }}
            >
              {folhear.previa(arrastando)}
            </span>
          )}
          <input
            type="range"
            aria-label="Folhear o livro"
            aria-valuetext={folhear.previa(valor)}
            min={folhear.min}
            max={folhear.max}
            step={1}
            value={valor}
            onChange={(e) => setArrastando(Number(e.target.value))}
            onPointerUp={soltar}
            onKeyUp={(e) => {
              if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") {
                soltar();
              }
            }}
            onBlur={() => setArrastando(null)}
            className="leitor-folhear block"
            style={{ ["--feito" as string]: `${feito}%` }}
          />
        </div>
      )}
    </footer>
  );
}
