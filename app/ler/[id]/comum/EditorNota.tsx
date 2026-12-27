"use client";

import { useEffect, useRef, useState } from "react";

/// A nota de um grifo, num post-it: letra à mão, como anotação na margem.
/// Salva ao sair do campo ou com Ctrl+Enter; Esc fecha sem mudar.
export default function EditorNota({
  ancora,
  trecho,
  inicial,
  aoSalvar,
  aoFechar,
}: {
  ancora: DOMRect;
  trecho: string;
  inicial: string;
  aoSalvar: (texto: string) => void;
  aoFechar: () => void;
}) {
  const [texto, setTexto] = useState(inicial);
  const campo = useRef<HTMLTextAreaElement>(null);
  const salvo = useRef(false);

  useEffect(() => {
    campo.current?.focus();
    campo.current?.setSelectionRange(inicial.length, inicial.length);
  }, [inicial.length]);

  function salvar() {
    if (salvo.current) return;
    salvo.current = true;
    if (texto.trim() !== inicial.trim()) aoSalvar(texto.trim());
    aoFechar();
  }

  const largura = 260;
  const left = Math.min(
    Math.max(ancora.left + ancora.width / 2 - largura / 2, 8),
    window.innerWidth - largura - 8,
  );
  const cabeAbaixo = ancora.bottom + 200 < window.innerHeight;
  const top = cabeAbaixo ? ancora.bottom + 10 : Math.max(ancora.top - 210, 56);

  return (
    <div
      role="dialog"
      aria-label="Nota do grifo"
      style={{ left, top, width: largura }}
      className="post-it fixed z-50 rounded-[3px]"
    >
      <p className="mb-1.5 line-clamp-2 text-[11px] text-tinta-2 italic">
        “{trecho}”
      </p>
      <textarea
        ref={campo}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            salvo.current = true;
            aoFechar();
          }
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) salvar();
        }}
        placeholder="escreve aqui…"
        aria-label="Nota"
        rows={4}
        className="font-mao block w-full resize-none bg-transparent text-[19px] leading-[1.15] text-acento-forte outline-none placeholder:text-acento-forte/50"
      />
      <p className="mt-1 text-right text-[10.5px] text-tinta-2">
        Ctrl+Enter salva · Esc fecha
      </p>
    </div>
  );
}
