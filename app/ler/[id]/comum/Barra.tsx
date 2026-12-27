"use client";

import Link from "next/link";
import { ArrowLeft, Check, Ellipsis, Pin } from "lucide-react";
import { useState, type ReactNode } from "react";

export type BotaoBarra = {
  id: string;
  rotulo: string;
  icone: ReactNode;
  /// `true` pinta o botão como ligado (menu aberto, ferramenta ativa).
  ativo?: boolean;
  /// "expandir" para botões que abrem menu ou gaveta; "alternar" para
  /// ferramentas que ligam e desligam.
  tipo?: "expandir" | "alternar";
  /// Fica à mostra na barra. O resto vai para o "⋯", com o nome escrito —
  /// ícone solto, sem nome, não diz nada a quem não decorou cada um.
  principal?: boolean;
  aoClicar: () => void;
};

/// A barra de cima do leitor: voltar, o livro, as poucas ferramentas
/// principais em ícones e o "⋯" com as outras. Fina e translúcida; some no
/// modo foco.
export default function Barra({
  titulo,
  autor,
  onde,
  botoes,
  visivel,
  segurar,
  fixar,
}: {
  titulo: string;
  autor: string | null;
  /// Capítulo atual, quando o livro tem sumário.
  onde?: string | null;
  botoes: BotaoBarra[];
  visivel: boolean;
  segurar: { onMouseEnter: () => void; onMouseLeave: () => void };
  /// O alfinete: fixa as barras na tela (desliga o modo foco) ou solta.
  fixar: { fixadas: boolean; alternar: () => void };
}) {
  const [mais, setMais] = useState(false);
  const principais = botoes.filter((b) => b.principal);
  const outros: BotaoBarra[] = [
    ...botoes.filter((b) => !b.principal),
    {
      id: "fixar",
      rotulo: fixar.fixadas
        ? "Soltar as barras: elas somem enquanto você lê"
        : "Fixar as barras na tela",
      icone: <Pin className="size-[17px]" fill={fixar.fixadas ? "currentColor" : "none"} />,
      tipo: "alternar",
      ativo: fixar.fixadas,
      aoClicar: fixar.alternar,
    },
  ];
  return (
    <header
      {...segurar}
      data-escondida={!visivel}
      style={{ transform: visivel ? "none" : "translateY(-100%)" }}
      className="leitor-barra absolute inset-x-0 top-0 z-30 flex h-12 items-center gap-1 border-b border-(--l-fio) bg-(--l-barra) px-2 backdrop-blur-sm"
    >
      <Link
        href="/"
        aria-label="Voltar à biblioteca"
        title="Voltar à biblioteca"
        className="leitor-icone"
      >
        <ArrowLeft className="size-[18px]" />
      </Link>

      <div className="ml-1 min-w-0 flex-1 leading-tight">
        <h1 className="truncate text-[13px] font-bold text-(--l-tinta)">
          {titulo}
        </h1>
        <p className="truncate text-[11px] text-(--l-tinta-2)">
          {[autor, onde].filter(Boolean).join(" · ") || " "}
        </p>
      </div>

      <nav aria-label="Ferramentas de leitura" className="flex items-center gap-0.5">
        {principais.map((b) => (
          <button
            key={b.id}
            type="button"
            title={b.rotulo}
            aria-label={b.rotulo}
            {...(b.tipo === "alternar"
              ? { "aria-pressed": Boolean(b.ativo) }
              : { "aria-expanded": Boolean(b.ativo) })}
            onClick={b.aoClicar}
            className="leitor-icone"
          >
            {b.icone}
          </button>
        ))}

        <span className="relative">
          <button
            type="button"
            title="Mais ferramentas"
            aria-label="Mais ferramentas"
            aria-expanded={mais}
            onClick={() => setMais((m) => !m)}
            className="leitor-icone"
          >
            <Ellipsis className="size-[18px]" />
          </button>
          {mais && (
            <>
              <button
                type="button"
                aria-label="Fechar"
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setMais(false)}
              />
              <ul className="leitor-cartao absolute top-11 right-0 z-50 w-72 rounded-xl p-1.5 text-[13px]">
                {outros.map((b) => {
                  const [nome, ...detalhe] = b.rotulo.split(":");
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setMais(false);
                          b.aoClicar();
                        }}
                        className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-(--l-tinta) hover:bg-(--l-realce) active:bg-(--l-realce)"
                      >
                        <span className="text-(--l-tinta-2)">{b.icone}</span>
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate">{nome}</span>
                          {detalhe.length > 0 && (
                            <span className="block truncate text-[11.5px] text-(--l-tinta-2)">
                              {detalhe.join(":").trim()}
                            </span>
                          )}
                        </span>
                        {b.tipo === "alternar" && b.ativo && (
                          <Check className="size-4 text-(--l-tinta-2)" aria-label="ligado" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </span>
      </nav>
    </header>
  );
}
