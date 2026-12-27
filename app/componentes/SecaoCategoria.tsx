"use client";

import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Categoria } from "./Mesa";

/// Uma categoria na biblioteca: título à mão com uma passada de marca-texto,
/// e os livros dela embaixo. Não é filtro — é prateleira.
///
/// `fixa` é a seção do topo, a dos livros sem categoria: tem nome, mas não
/// sai do lugar nem pode ser apagada — o menu só renomeia.
export default function SecaoCategoria({
  categoria,
  quantidade,
  anterior = null,
  seguinte = null,
  fixa = false,
  children,
}: {
  categoria: Categoria;
  quantidade: number;
  anterior?: Categoria | null;
  seguinte?: Categoria | null;
  fixa?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [renomeando, setRenomeando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Clique fora fecha o menu.
  useEffect(() => {
    if (!menu) return;
    const fechar = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("pointerdown", fechar);
    return () => window.removeEventListener("pointerdown", fechar);
  }, [menu]);

  async function alterar(dados: { nome?: string; ordem?: number }, id = categoria.id) {
    const r = await fetch(fixa ? "/api/categorias/topo" : `/api/categorias/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
    if (!r.ok) {
      const json = await r.json().catch(() => ({}));
      setErro(json.erro ?? "Não deu para salvar.");
      return false;
    }
    setErro(null);
    return true;
  }

  /// Subir ou descer a seção: troca de lugar com a vizinha.
  async function trocarCom(vizinha: Categoria) {
    setMenu(false);
    await Promise.all([
      alterar({ ordem: vizinha.ordem }),
      alterar({ ordem: categoria.ordem }, vizinha.id),
    ]);
    router.refresh();
  }

  async function apagar() {
    setMenu(false);
    const aviso =
      quantidade > 0
        ? `Apagar a categoria "${categoria.nome}"? Os ${quantidade} livros dela voltam para o topo, sem categoria.`
        : `Apagar a categoria "${categoria.nome}"?`;
    if (!confirm(aviso)) return;
    await fetch(`/api/categorias/${categoria.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    // Uma linha de pauta (28px) entre uma categoria e outra: com 48px a
    // estante ficava comprida demais, cada prateleira longe da outra.
    <section aria-label={categoria.nome} className={fixa ? "mt-6" : "mt-7"}>
      <div className="mb-3 flex items-center gap-3">
        {renomeando ? (
          <input
            autoFocus
            defaultValue={categoria.nome}
            aria-label="Nome da categoria"
            maxLength={60}
            onBlur={async (e) => {
              const nome = e.target.value.trim();
              if (nome && nome !== categoria.nome && (await alterar({ nome }))) {
                router.refresh();
              }
              setRenomeando(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setRenomeando(false);
            }}
            className="font-mao w-56 border-b-[1.5px] border-acento bg-transparent text-[21px] leading-tight text-acento outline-none"
          />
        ) : (
          <h2 className="t-mao titulo-grifado text-[21px] leading-tight">{categoria.nome}</h2>
        )}
        <span className="t-meta text-tinta-2 tabular-nums">{quantidade}</span>
        <span aria-hidden="true" className="flex-1" />

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-label={`Opções da categoria ${categoria.nome}`}
            aria-expanded={menu}
            className="flex size-7 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>
          {menu && (
            <div
              role="menu"
              className="absolute top-8 right-0 z-20 w-48 rounded-xl border border-fio bg-papel-cartao p-1 text-[13px] shadow-[0_12px_28px_-12px_rgb(31_36_48/0.35)]"
            >
              <ItemMenu
                icone={<Pencil className="size-3.5" />}
                aoClicar={() => {
                  setMenu(false);
                  setRenomeando(true);
                }}
              >
                Renomear
              </ItemMenu>
              {!fixa && anterior && (
                <ItemMenu icone={<ArrowUp className="size-3.5" />} aoClicar={() => trocarCom(anterior)}>
                  Subir
                </ItemMenu>
              )}
              {!fixa && seguinte && (
                <ItemMenu icone={<ArrowDown className="size-3.5" />} aoClicar={() => trocarCom(seguinte)}>
                  Descer
                </ItemMenu>
              )}
              {!fixa && (
                <ItemMenu
                  icone={<Trash2 className="size-3.5" />}
                  aoClicar={apagar}
                  perigo
                >
                  Apagar categoria
                </ItemMenu>
              )}
            </div>
          )}
        </div>
      </div>
      {erro && <p className="mb-3 text-[12.5px] text-perigo">{erro}</p>}
      {children}
    </section>
  );
}

function ItemMenu({
  icone,
  aoClicar,
  perigo,
  children,
}: {
  icone: ReactNode;
  aoClicar: () => void;
  perigo?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={aoClicar}
      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left ${
        perigo ? "text-perigo hover:bg-perigo-fundo" : "text-tinta hover:bg-barra"
      }`}
    >
      <span aria-hidden="true">{icone}</span>
      {children}
    </button>
  );
}

/// "+ nova categoria", no fim da biblioteca. Vira um campo ao clicar.
export function NovaCategoria() {
  const router = useRouter();
  const [aberta, setAberta] = useState(false);
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function criar() {
    const limpo = nome.trim();
    if (!limpo) {
      setAberta(false);
      return;
    }
    setSalvando(true);
    await fetch("/api/categorias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: limpo }),
    }).catch(() => {});
    setSalvando(false);
    setNome("");
    setAberta(false);
    router.refresh();
  }

  return (
    <div className="mt-7 mb-4">
      {aberta ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            criar();
          }}
          className="flex items-center gap-3"
        >
          <input
            autoFocus
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setAberta(false)}
            onBlur={() => !nome.trim() && setAberta(false)}
            placeholder="nome da categoria"
            aria-label="Nome da nova categoria"
            maxLength={60}
            className="font-mao w-64 border-b-[1.5px] border-acento bg-transparent text-[21px] leading-tight text-acento outline-none placeholder:text-acento/45"
          />
          <button
            type="submit"
            disabled={salvando}
            className="h-8 rounded-full bg-acento px-4 text-[12px] font-semibold text-white disabled:opacity-50"
          >
            Criar
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAberta(true)}
          className="t-mao text-[20px] opacity-80 transition-opacity hover:opacity-100"
        >
          + nova categoria
        </button>
      )}
    </div>
  );
}
