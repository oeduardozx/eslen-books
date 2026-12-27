"use client";

import { useState } from "react";

/// A nota de 1 a 10, na ficha do livro e do artigo: os dez números numa
/// fileira e o escolhido circulado à caneta. Clicar no circulado tira a nota.
///
/// Guarda a escolha na hora — a ficha só recebe o valor novo quando o
/// servidor responde, e o círculo não pode ficar esperando.
export default function NotaDe10({
  valor,
  aoMudar,
  desabilitado = false,
}: {
  valor: number | null;
  aoMudar: (nota: number | null) => void;
  desabilitado?: boolean;
}) {
  const [nota, setNota] = useState(valor);

  function escolher(n: number) {
    const nova = n === nota ? null : n;
    setNota(nova);
    aoMudar(nova);
  }

  return (
    <div className="mt-5">
      <p className="t-meta mb-1.5 text-tinta-2">
        Minha nota
        {nota !== null && (
          <span className="font-semibold text-tinta tabular-nums"> · {nota}/10</span>
        )}
      </p>
      <div role="radiogroup" aria-label="Nota de 1 a 10" className="grid grid-cols-10">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={nota === n}
            aria-label={nota === n ? `Nota ${n} — clique para tirar` : `Nota ${n}`}
            disabled={desabilitado}
            onClick={() => escolher(n)}
            className={`flex h-7 items-center justify-center text-[13px] tabular-nums transition-colors disabled:opacity-40 ${
              nota === n
                ? "circulo-mao font-bold text-acento"
                : "text-tinta-2 hover:text-acento"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
