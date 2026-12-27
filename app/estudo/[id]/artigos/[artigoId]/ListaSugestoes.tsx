"use client";

import { ReactRenderer } from "@tiptap/react";
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { FileText, Plus } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { ItemComando, ItemLink } from "./extensoes";

type Controle = { onKeyDown: (e: KeyboardEvent) => boolean };

/// A lista que aparece embaixo do cursor ao digitar "/" (comandos) ou "[["
/// (artigos para linkar). Setas escolhem, Enter aplica, Esc fecha.
function useEscolha<I>(items: I[], aplicar: (item: I) => void, ref: React.Ref<Controle>) {
  const [escolhido, setEscolhido] = useState(0);
  const [itensAntes, setItensAntes] = useState(items);
  if (items !== itensAntes) {
    setItensAntes(items);
    setEscolhido(0);
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (!items.length) return false;
      if (e.key === "ArrowDown") {
        setEscolhido((i) => (i + 1) % items.length);
        return true;
      }
      if (e.key === "ArrowUp") {
        setEscolhido((i) => (i - 1 + items.length) % items.length);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const item = items[escolhido];
        if (item) aplicar(item);
        return true;
      }
      return false;
    },
  }));

  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    lista.current
      ?.querySelector(`[data-indice="${escolhido}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [escolhido]);

  return { escolhido, setEscolhido, lista };
}

export const MenuComandos = forwardRef<Controle, SuggestionProps<ItemComando, ItemComando>>(
  function MenuComandos({ items, command }, ref) {
    const { escolhido, setEscolhido, lista } = useEscolha(items, command, ref);
    if (!items.length) {
      return (
        <div className="menu-flutuante w-64 px-3 py-2.5 text-[12.5px] text-tinta-2">
          Nenhum comando com esse nome.
        </div>
      );
    }
    return (
      <div ref={lista} role="listbox" aria-label="Comandos" className="menu-flutuante max-h-80 w-72 overflow-y-auto">
        {items.map((item, i) => {
          const cabeca = i === 0 || items[i - 1].grupo !== item.grupo ? item.grupo : null;
          const Icone = item.icone;
          return (
            <div key={item.titulo}>
              {cabeca && <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-tinta-2">{cabeca}</p>}
              <button
                type="button"
                role="option"
                data-indice={i}
                aria-selected={i === escolhido}
                onMouseEnter={() => setEscolhido(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => command(item)}
                className="item-menu"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-fio bg-papel-cartao">
                  <Icone className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[13px] font-semibold text-tinta">{item.titulo}</span>
                  <span className="block truncate text-[11.5px] text-tinta-2">{item.descricao}</span>
                </span>
                {item.atalho && <kbd className="tecla">{item.atalho}</kbd>}
              </button>
            </div>
          );
        })}
      </div>
    );
  },
);

export const MenuLinks = forwardRef<Controle, SuggestionProps<ItemLink, ItemLink>>(
  function MenuLinks({ items, command, query }, ref) {
    const { escolhido, setEscolhido, lista } = useEscolha(items, command, ref);
    return (
      <div ref={lista} role="listbox" aria-label="Artigos" className="menu-flutuante max-h-72 w-72 overflow-y-auto">
        <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-tinta-2">
          Linkar um artigo deste livro
        </p>
        {!items.length && (
          <p className="px-2.5 pb-2 text-[12.5px] text-tinta-2">
            {query ? "Nenhum artigo com esse nome." : "Digite o título do artigo."}
          </p>
        )}
        {items.map((item, i) => (
          <button
            key={`${item.titulo}-${item.novo ? "n" : "e"}`}
            type="button"
            role="option"
            data-indice={i}
            aria-selected={i === escolhido}
            onMouseEnter={() => setEscolhido(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => command(item)}
            className="item-menu"
          >
            {item.novo ? (
              <Plus className="size-4 shrink-0 text-acento" aria-hidden="true" />
            ) : (
              <FileText className="size-4 shrink-0 text-tinta-2" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate text-left text-[13px]">
              {item.novo ? (
                <>
                  Criar <strong>“{item.titulo}”</strong>
                </>
              ) : (
                item.titulo
              )}
            </span>
          </button>
        ))}
      </div>
    );
  },
);

/// Liga um desses menus ao plugin de sugestão do TipTap: monta embaixo do
/// cursor, repassa as teclas e desmonta ao sair.
export function renderizar<I>(
  Componente: React.ForwardRefExoticComponent<
    SuggestionProps<I, I> & React.RefAttributes<Controle>
  >,
) {
  return () => {
    let componente: ReactRenderer<Controle, SuggestionProps<I, I>> | null = null;
    let desmontar: (() => void) | null = null;
    return {
      onStart: (props: SuggestionProps<I, I>) => {
        componente = new ReactRenderer(Componente, { props, editor: props.editor });
        const el = componente.element as HTMLElement;
        el.style.zIndex = "60";
        desmontar = props.mount(el);
      },
      onUpdate: (props: SuggestionProps<I, I>) => componente?.updateProps(props),
      onKeyDown: ({ event }: SuggestionKeyDownProps) =>
        componente?.ref?.onKeyDown(event) ?? false,
      onExit: () => {
        desmontar?.();
        componente?.destroy();
        componente = null;
        desmontar = null;
      },
    };
  };
}
