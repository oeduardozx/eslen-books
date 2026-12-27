"use client";

import { FUNDO, TRACO_NOTA, retangulos, type Grifo } from "../comum/anotacoes";

/// Os grifos de uma página, desenhados por baixo da camada de texto.
/// As posições são frações da página, então acompanham qualquer zoom sem
/// recalcular nada.
export function CamadaGrifos({ grifos }: { grifos: Grifo[] }) {
  if (grifos.length === 0) return null;
  return (
    <div className="pdf-grifos" aria-hidden="true">
      {grifos.flatMap((g) =>
        retangulos(g).map(([x, y, l, a], i) => (
          <div
            key={`${g.id}-${i}`}
            className="absolute rounded-[2px]"
            style={{
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              width: `${l * 100}%`,
              height: `${a * 100}%`,
              // Nota sem grifo: nada de tinta, só um pontilhado embaixo.
              ...(g.color === "nota"
                ? { borderBottom: `1.5px dotted ${TRACO_NOTA}`, borderRadius: 0 }
                : { background: FUNDO[g.color] }),
            }}
          />
        )),
      )}
    </div>
  );
}

/// Um post-it preso na borda direita da página, na altura de cada grifo que
/// tem nota. Clicar abre a nota.
export function MarcasDeNota({
  grifos,
  aoAbrir,
}: {
  grifos: Grifo[];
  aoAbrir: (g: Grifo, ancora: DOMRect) => void;
}) {
  const comNota = grifos.filter((g) => g.note);
  if (comNota.length === 0) return null;
  return (
    <div className="pdf-marcas">
      {comNota.map((g) => {
        const [, y] = retangulos(g)[0] ?? [0, 0];
        return (
          <button
            key={g.id}
            type="button"
            onClick={(e) => aoAbrir(g, e.currentTarget.getBoundingClientRect())}
            aria-label={`Nota: ${g.note}`}
            title={g.note ?? undefined}
            className="absolute -right-2.5 size-5 rotate-[5deg] rounded-[2px] bg-post-it shadow-[0_4px_8px_-3px_rgb(31_36_48/0.5)] transition-transform hover:scale-110"
            style={{ top: `calc(${y * 100}% - 2px)` }}
          >
            <span className="absolute inset-x-1 top-1.5 h-px bg-acento/50" />
            <span className="absolute inset-x-1 top-2.5 h-px bg-acento/50" />
            <span className="absolute top-3.5 right-2 left-1 h-px bg-acento/50" />
          </button>
        );
      })}
    </div>
  );
}
