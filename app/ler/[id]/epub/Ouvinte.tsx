"use client";

import { Pause, Play, Square } from "lucide-react";
import type { useOuvir } from "./useOuvir";

const VELOCIDADES = [0.8, 1, 1.25, 1.5, 1.75, 2];

/// O tocador do "Ouvir", acima da pílula de baixo: pausar, parar, a
/// velocidade (um toque passa para a seguinte) e a voz.
export default function Ouvinte({ ouvir }: { ouvir: ReturnType<typeof useOuvir> }) {
  if (ouvir.estado === "parado") return null;
  const proxima =
    VELOCIDADES[(VELOCIDADES.indexOf(ouvir.velocidade) + 1) % VELOCIDADES.length] ?? 1;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-16 z-30 flex justify-center px-3">
      <div
        role="region"
        aria-label="Leitura em voz alta"
        className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-(--l-pilula) px-1.5 py-1 text-[12px] text-white shadow-lg"
      >
        {ouvir.estado === "lendo" ? (
          <button
            type="button"
            onClick={ouvir.pausar}
            aria-label="Pausar"
            className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
          >
            <Pause className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={ouvir.continuar}
            aria-label="Continuar"
            className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
          >
            <Play className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={ouvir.parar}
          aria-label="Parar a leitura"
          className="flex size-8 items-center justify-center rounded-full hover:bg-white/10"
        >
          <Square className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => ouvir.mudarVelocidade(proxima)}
          title="Velocidade da voz"
          className="h-8 rounded-full px-2.5 font-semibold tabular-nums hover:bg-white/10"
        >
          {String(ouvir.velocidade).replace(".", ",")}×
        </button>
        {ouvir.vozes.length > 1 && (
          <select
            value={ouvir.voz ?? ""}
            onChange={(e) => ouvir.mudarVoz(e.target.value)}
            aria-label="Voz"
            className="h-8 max-w-40 truncate rounded-full bg-transparent px-2 text-[12px] text-white outline-none hover:bg-white/10 [&>option]:text-black"
          >
            {ouvir.vozes.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name.replace(/^Microsoft |^Google /, "").replace(/ - .*$| Online.*$/, "")}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
