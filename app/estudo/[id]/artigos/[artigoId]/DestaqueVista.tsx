"use client";

import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import {
  BookA,
  CircleAlert,
  CircleHelp,
  FlaskConical,
  Lightbulb,
  ListChecks,
  StickyNote,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { TipoDestaque } from "./extensoes";

export const DESTAQUES: Record<
  TipoDestaque,
  { rotulo: string; icone: React.ComponentType<{ className?: string }> }
> = {
  nota: { rotulo: "Nota", icone: StickyNote },
  definicao: { rotulo: "Definição", icone: BookA },
  dica: { rotulo: "Dica", icone: Lightbulb },
  importante: { rotulo: "Importante", icone: CircleAlert },
  atencao: { rotulo: "Atenção", icone: TriangleAlert },
  exemplo: { rotulo: "Exemplo", icone: FlaskConical },
  pergunta: { rotulo: "Pergunta", icone: CircleHelp },
  resumo: { rotulo: "Resumo", icone: ListChecks },
};

/// Bloco de destaque: faixa colorida com o tipo em cima e o texto embaixo.
/// Clicar no tipo troca (nota, dica, definição…).
export default function DestaqueVista({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const tipo = (node.attrs.tipo as TipoDestaque) ?? "nota";
  const { rotulo, icone: Icone } = DESTAQUES[tipo] ?? DESTAQUES.nota;
  const [menu, setMenu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [menu]);

  return (
    <NodeViewWrapper className="destaque" data-tipo={tipo}>
      <div className="destaque-cabeca" contentEditable={false} ref={caixa}>
        <button
          type="button"
          className="destaque-tipo"
          disabled={!editor.isEditable}
          aria-haspopup="menu"
          aria-expanded={menu}
          title={editor.isEditable ? "Trocar o tipo" : undefined}
          onClick={() => setMenu((m) => !m)}
        >
          <Icone className="size-4" aria-hidden="true" />
          {rotulo}
        </button>
        {menu && (
          <div role="menu" className="menu-flutuante absolute top-8 left-0 z-20 w-44">
            {(Object.keys(DESTAQUES) as TipoDestaque[]).map((t) => {
              const { rotulo: r, icone: I } = DESTAQUES[t];
              return (
                <button
                  key={t}
                  type="button"
                  role="menuitemradio"
                  aria-checked={t === tipo}
                  data-tipo={t}
                  className="item-menu"
                  onClick={() => {
                    updateAttributes({ tipo: t });
                    setMenu(false);
                  }}
                >
                  <I className="destaque-icone size-4" aria-hidden="true" />
                  {r}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <NodeViewContent className="destaque-corpo" />
    </NodeViewWrapper>
  );
}
