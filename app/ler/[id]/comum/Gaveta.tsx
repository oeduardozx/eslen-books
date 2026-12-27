"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

/// Gaveta lateral do leitor: à esquerda o sumário e as páginas; à direita o
/// caderno e o parceiro. Empurra a página em vez de cobrir o texto.
export default function Gaveta({
  lado,
  titulo,
  fechar,
  acoes,
  children,
  largura = "w-80",
  rolagem = true,
}: {
  lado: "esquerda" | "direita";
  titulo: string;
  fechar: () => void;
  acoes?: ReactNode;
  children: ReactNode;
  largura?: string;
  /// `false` quando o conteúdo cuida da própria rolagem — o parceiro rola
  /// só as mensagens e deixa a caixa de pergunta fixa embaixo.
  rolagem?: boolean;
}) {
  return (
    <aside
      aria-label={titulo}
      className={`entrada relative z-20 flex ${largura} shrink-0 flex-col bg-(--l-cartao) pt-12 text-(--l-tinta) max-sm:fixed max-sm:inset-0 max-sm:z-40 max-sm:w-full max-sm:pt-0 ${
        lado === "esquerda"
          ? "border-r border-(--l-fio)"
          : "border-l border-(--l-fio)"
      }`}
    >
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="t-mao flex-1 text-[22px]">{titulo}</h2>
        {acoes}
        <button
          type="button"
          onClick={fechar}
          aria-label="Fechar"
          title="Fechar"
          className="leitor-icone size-8"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div
        className={`min-h-0 flex-1 px-4 ${
          rolagem ? "overflow-y-auto pb-6" : "overflow-hidden"
        }`}
      >
        {children}
      </div>
    </aside>
  );
}

/// Abas simples dentro de uma gaveta.
export function Abas<T extends string>({
  abas,
  atual,
  aoMudar,
}: {
  abas: { valor: T; rotulo: string }[];
  atual: T;
  aoMudar: (v: T) => void;
}) {
  return (
    <div role="tablist" className="mb-3 flex gap-4 border-b border-(--l-fio)">
      {abas.map((a) => (
        <button
          key={a.valor}
          role="tab"
          type="button"
          aria-selected={atual === a.valor}
          onClick={() => aoMudar(a.valor)}
          className={`-mb-px border-b-2 pb-2 text-[12px] transition-colors ${
            atual === a.valor
              ? "border-(--acento) font-semibold text-(--l-tinta)"
              : "border-transparent text-(--l-tinta-2) hover:text-(--l-tinta)"
          }`}
        >
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}

/// Item de lista clicável dentro de uma gaveta (sumário, marcador, busca).
export function ItemGaveta({
  aoClicar,
  ativo,
  recuo = 0,
  children,
  depois,
}: {
  aoClicar: () => void;
  ativo?: boolean;
  recuo?: number;
  children: ReactNode;
  depois?: ReactNode;
}) {
  return (
    <li className="group flex items-start gap-1">
      <button
        type="button"
        onClick={aoClicar}
        aria-current={ativo ? "location" : undefined}
        style={{ paddingLeft: `${8 + recuo * 12}px` }}
        className={`min-w-0 flex-1 rounded-md py-1.5 pr-2 text-left text-[13px] leading-snug hover:bg-(--l-realce) ${
          ativo ? "font-semibold text-(--l-realce-tinta)" : ""
        }`}
      >
        {children}
      </button>
      {depois}
    </li>
  );
}
