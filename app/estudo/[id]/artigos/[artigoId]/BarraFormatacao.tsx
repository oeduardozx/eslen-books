"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Bold,
  Check,
  ChevronDown,
  Code,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { CellSelection } from "@tiptap/pm/tables";
import { useEffect, useRef, useState } from "react";
import { DESTAQUES } from "./DestaqueVista";
import { CORES_MARCA, type CorMarca, type TipoDestaque } from "./extensoes";

const ctrl = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl";

function useEstado(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bloco: e.isActive("heading", { level: 1 })
        ? "1"
        : e.isActive("heading", { level: 2 })
          ? "2"
          : e.isActive("heading", { level: 3 })
            ? "3"
            : "p",
      negrito: e.isActive("bold"),
      italico: e.isActive("italic"),
      sublinhado: e.isActive("underline"),
      riscado: e.isActive("strike"),
      codigo: e.isActive("code"),
      link: e.isActive("link"),
      marca: e.isActive("highlight") ? ((e.getAttributes("highlight").cor as CorMarca) ?? "amarelo") : null,
      lista: e.isActive("bulletList"),
      numerada: e.isActive("orderedList"),
      tarefas: e.isActive("taskList"),
      citacao: e.isActive("blockquote"),
      destaque: e.isActive("destaque") ? (e.getAttributes("destaque").tipo as TipoDestaque) : null,
      tabela: e.isActive("table"),
      desfazer: e.can().undo(),
      refazer: e.can().redo(),
    }),
  });
}

function Botao({
  ativo,
  titulo,
  onClick,
  children,
  disabled,
}: {
  ativo?: boolean;
  titulo: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo.replace(/ \(.*\)$/, "")}
      aria-pressed={ativo ?? undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="botao-formato"
    >
      {children}
    </button>
  );
}

/// Um botão que abre uma lista embaixo — estilo do bloco, cores, destaque.
function Menu({
  rotulo,
  titulo,
  largura = "w-48",
  children,
}: {
  rotulo: React.ReactNode;
  titulo: string;
  largura?: string;
  children: (fechar: () => void) => React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        title={titulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setAberto((a) => !a)}
        className="botao-formato gap-1 px-2"
      >
        {rotulo}
        <ChevronDown className="size-3 text-tinta-2" aria-hidden="true" />
      </button>
      {aberto && (
        <div role="menu" className={`menu-flutuante absolute top-full left-0 z-40 mt-1 ${largura}`}>
          {children(() => setAberto(false))}
        </div>
      )}
    </div>
  );
}

const Separador = () => <span aria-hidden="true" className="mx-1 h-5 w-px bg-fio" />;

const BLOCOS = [
  { valor: "p", rotulo: "Texto", classe: "text-[13px]" },
  { valor: "1", rotulo: "Título 1", classe: "text-[17px] font-extrabold" },
  { valor: "2", rotulo: "Título 2", classe: "text-[15px] font-extrabold" },
  { valor: "3", rotulo: "Título 3", classe: "text-[13.5px] font-bold" },
] as const;

const NOME_COR: Record<CorMarca, string> = {
  amarelo: "Amarelo",
  verde: "Verde",
  azul: "Azul",
  rosa: "Rosa",
};

function MenuMarca({ editor, atual }: { editor: Editor; atual: CorMarca | null }) {
  return (
    <Menu
      titulo="Marca-texto"
      largura="w-40"
      rotulo={
        <span className="relative">
          <Highlighter className="size-4" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -bottom-1 left-0 h-[3px] w-4 rounded-full"
            style={{ background: `var(--caneta-${atual ?? "amarelo"})` }}
          />
        </span>
      }
    >
      {(fechar) => (
        <>
          {CORES_MARCA.map((cor) => (
            <button
              key={cor}
              type="button"
              role="menuitemradio"
              aria-checked={atual === cor}
              className="item-menu"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().marcar(cor).run();
                fechar();
              }}
            >
              <span className="size-4 rounded-[4px]" style={{ background: `var(--caneta-${cor})` }} />
              <span className="flex-1 text-left">{NOME_COR[cor]}</span>
              {atual === cor && <Check className="size-3.5 text-acento" aria-hidden="true" />}
            </button>
          ))}
          {atual && (
            <button
              type="button"
              className="item-menu text-tinta-2"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().unsetMark("highlight").run();
                fechar();
              }}
            >
              <span className="size-4 rounded-[4px] border border-fio-forte" />
              Tirar a cor
            </button>
          )}
        </>
      )}
    </Menu>
  );
}

/// Pede o endereço do link num campo pequeno, sem janela do navegador.
function BotaoLink({ editor, ativo }: { editor: Editor; ativo: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [url, setUrl] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  function aplicar() {
    const limpo = url.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!limpo) chain.unsetLink().run();
    else chain.setLink({ href: /^(https?:|mailto:|\/|#)/i.test(limpo) ? limpo : `https://${limpo}` }).run();
    setAberto(false);
  }

  return (
    <div ref={caixa} className="relative">
      <Botao
        ativo={ativo}
        titulo="Link"
        onClick={() => {
          setUrl((editor.getAttributes("link").href as string) ?? "");
          setAberto((a) => !a);
        }}
      >
        <Link2 className="size-4" aria-hidden="true" />
      </Botao>
      {aberto && (
        <div className="menu-flutuante absolute top-full left-0 z-40 mt-1 flex w-80 items-center gap-1.5 p-1.5">
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                aplicar();
              }
              if (e.key === "Escape") setAberto(false);
            }}
            placeholder="cole o endereço"
            aria-label="Endereço do link"
            className="h-8 min-w-0 flex-1 rounded-md border border-fio-forte bg-papel-cartao px-2 text-[13px] text-tinta outline-none focus:border-acento"
          />
          <button
            type="button"
            onClick={aplicar}
            className="h-8 rounded-md bg-acento px-3 text-[12.5px] font-semibold text-white"
          >
            Ok
          </button>
          {ativo && (
            <button
              type="button"
              title="Tirar o link"
              aria-label="Tirar o link"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setAberto(false);
              }}
              className="botao-formato"
            >
              <Unlink className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/// A barra fixa em cima da folha: tudo de formatação ao alcance, com os
/// atalhos no título de cada botão. Dentro de uma tabela aparecem os
/// comandos de linha e coluna.
export default function BarraFormatacao({ editor }: { editor: Editor }) {
  const s = useEstado(editor);
  const bloco = BLOCOS.find((b) => b.valor === s.bloco) ?? BLOCOS[0];
  const c = () => editor.chain().focus();

  return (
    <div role="toolbar" aria-label="Formatação" className="barra-formato">
      <Menu titulo="Estilo do parágrafo" largura="w-44" rotulo={<span className="w-16 text-left text-[12.5px]">{bloco.rotulo}</span>}>
        {(fechar) =>
          BLOCOS.map((b) => (
            <button
              key={b.valor}
              type="button"
              role="menuitemradio"
              aria-checked={s.bloco === b.valor}
              className="item-menu"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (b.valor === "p") c().setParagraph().run();
                else c().setHeading({ level: Number(b.valor) as 1 | 2 | 3 }).run();
                fechar();
              }}
            >
              <span className={`flex-1 text-left text-tinta ${b.classe}`}>{b.rotulo}</span>
              <kbd className="tecla">{b.valor === "p" ? `${ctrl}+Alt+0` : `${ctrl}+Alt+${b.valor}`}</kbd>
            </button>
          ))
        }
      </Menu>
      <Separador />
      <Botao ativo={s.negrito} titulo={`Negrito (${ctrl}+B)`} onClick={() => c().toggleBold().run()}>
        <Bold className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.italico} titulo={`Itálico (${ctrl}+I)`} onClick={() => c().toggleItalic().run()}>
        <Italic className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.sublinhado} titulo={`Sublinhado (${ctrl}+U)`} onClick={() => c().toggleUnderline().run()}>
        <Underline className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.riscado} titulo={`Riscado (${ctrl}+Shift+S)`} onClick={() => c().toggleStrike().run()}>
        <Strikethrough className="size-4" aria-hidden="true" />
      </Botao>
      <MenuMarca editor={editor} atual={s.marca} />
      <Botao ativo={s.codigo} titulo={`Código (${ctrl}+E)`} onClick={() => c().toggleCode().run()}>
        <Code className="size-4" aria-hidden="true" />
      </Botao>
      <BotaoLink editor={editor} ativo={s.link} />
      <Separador />
      <Botao ativo={s.lista} titulo={`Lista (${ctrl}+Shift+8)`} onClick={() => c().toggleBulletList().run()}>
        <List className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.numerada} titulo={`Lista numerada (${ctrl}+Shift+7)`} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.tarefas} titulo={`Tarefas (${ctrl}+Shift+9)`} onClick={() => c().toggleTaskList().run()}>
        <ListTodo className="size-4" aria-hidden="true" />
      </Botao>
      <Separador />
      <Botao ativo={s.citacao} titulo={`Citação (${ctrl}+Shift+B)`} onClick={() => c().toggleBlockquote().run()}>
        <Quote className="size-4" aria-hidden="true" />
      </Botao>
      <Menu
        titulo="Destaque"
        largura="w-48"
        rotulo={(() => {
          const I = DESTAQUES[s.destaque ?? "nota"].icone;
          return <I className={`size-4 ${s.destaque ? "text-acento" : ""}`} aria-hidden="true" />;
        })()}
      >
        {(fechar) => (
          <>
            {(Object.keys(DESTAQUES) as TipoDestaque[]).map((t) => {
              const { rotulo, icone: I } = DESTAQUES[t];
              return (
                <button
                  key={t}
                  type="button"
                  role="menuitemradio"
                  aria-checked={s.destaque === t}
                  data-tipo={t}
                  className="item-menu"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (s.destaque) c().mudarDestaque(t).run();
                    else c().alternarDestaque(t).run();
                    fechar();
                  }}
                >
                  <I className="destaque-icone size-4" aria-hidden="true" />
                  <span className="flex-1 text-left">{rotulo}</span>
                  {s.destaque === t && <Check className="size-3.5 text-acento" aria-hidden="true" />}
                </button>
              );
            })}
            {s.destaque && (
              <button
                type="button"
                className="item-menu text-tinta-2"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  c().lift("destaque").run();
                  fechar();
                }}
              >
                <span className="size-4" />
                Tirar o destaque
              </button>
            )}
          </>
        )}
      </Menu>
      <Botao
        titulo="Tabela"
        ativo={s.tabela}
        onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        <Table className="size-4" aria-hidden="true" />
      </Botao>
      <Botao titulo="Divisor (---)" onClick={() => c().setHorizontalRule().run()}>
        <Minus className="size-4" aria-hidden="true" />
      </Botao>

      {s.tabela && (
        <>
          <Separador />
          <Botao titulo="Linha embaixo" onClick={() => c().addRowAfter().run()}>
            <BetweenHorizontalStart className="size-4" aria-hidden="true" />
          </Botao>
          <Botao titulo="Coluna à direita" onClick={() => c().addColumnAfter().run()}>
            <BetweenVerticalStart className="size-4" aria-hidden="true" />
          </Botao>
          <Botao titulo="Apagar linha" onClick={() => c().deleteRow().run()}>
            <span className="text-[11px] font-bold">−L</span>
          </Botao>
          <Botao titulo="Apagar coluna" onClick={() => c().deleteColumn().run()}>
            <span className="text-[11px] font-bold">−C</span>
          </Botao>
          <Botao titulo="Apagar tabela" onClick={() => c().deleteTable().run()}>
            <Trash2 className="size-4" aria-hidden="true" />
          </Botao>
        </>
      )}

      <span className="flex-1" />
      <Botao titulo={`Desfazer (${ctrl}+Z)`} disabled={!s.desfazer} onClick={() => c().undo().run()}>
        <Undo2 className="size-4" aria-hidden="true" />
      </Botao>
      <Botao titulo={`Refazer (${ctrl}+Shift+Z)`} disabled={!s.refazer} onClick={() => c().redo().run()}>
        <Redo2 className="size-4" aria-hidden="true" />
      </Botao>
    </div>
  );
}

/// O menu que aparece em cima do texto selecionado: o básico sem ir até a
/// barra.
export function MenuSelecao({ editor }: { editor: Editor }) {
  const s = useEstado(editor);
  const c = () => editor.chain().focus();
  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, state }) =>
        e.isEditable &&
        !state.selection.empty &&
        !e.isActive("codeBlock") &&
        !e.isActive("linkInterno") &&
        !(state.selection instanceof CellSelection)
      }
      className="menu-selecao"
    >
      <Botao ativo={s.bloco === "2"} titulo="Seção" onClick={() => c().toggleHeading({ level: 2 }).run()}>
        <span className="text-[12px] font-extrabold">H2</span>
      </Botao>
      <Botao ativo={s.bloco === "3"} titulo="Subseção" onClick={() => c().toggleHeading({ level: 3 }).run()}>
        <span className="text-[12px] font-extrabold">H3</span>
      </Botao>
      <Separador />
      <Botao ativo={s.negrito} titulo="Negrito" onClick={() => c().toggleBold().run()}>
        <Bold className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.italico} titulo="Itálico" onClick={() => c().toggleItalic().run()}>
        <Italic className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.sublinhado} titulo="Sublinhado" onClick={() => c().toggleUnderline().run()}>
        <Underline className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.riscado} titulo="Riscado" onClick={() => c().toggleStrike().run()}>
        <Strikethrough className="size-4" aria-hidden="true" />
      </Botao>
      <Separador />
      {CORES_MARCA.map((cor) => (
        <Botao key={cor} ativo={s.marca === cor} titulo={`Marca-texto ${NOME_COR[cor].toLowerCase()}`} onClick={() => c().marcar(cor).run()}>
          <span className="size-3.5 rounded-full" style={{ background: `var(--caneta-${cor})` }} />
        </Botao>
      ))}
      <Separador />
      <Botao ativo={s.codigo} titulo="Código" onClick={() => c().toggleCode().run()}>
        <Code className="size-4" aria-hidden="true" />
      </Botao>
      <Botao ativo={s.citacao} titulo="Citação" onClick={() => c().toggleBlockquote().run()}>
        <Quote className="size-4" aria-hidden="true" />
      </Botao>
    </BubbleMenu>
  );
}
