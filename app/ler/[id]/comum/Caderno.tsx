"use client";

import { Download, StickyNote, Trash2 } from "lucide-react";
import { useState } from "react";
import { CORES, FUNDO, type Cor, type Grifo } from "./anotacoes";

/// O caderno do livro: todos os grifos e notas num lugar só, na ordem do
/// livro, com filtro por cor e exportação em Markdown (o Notebook do Kindle).
export default function Caderno({
  grifos,
  rotulo,
  irPara,
  aoNota,
  aoApagar,
  aoExportar,
}: {
  grifos: Grifo[];
  /// "pág. 12", "cap. 3"…
  rotulo: (g: Grifo) => string;
  irPara: (g: Grifo) => void;
  aoNota: (g: Grifo, nota: string) => void;
  aoApagar: (g: Grifo) => void;
  aoExportar: () => void;
}) {
  const [filtro, setFiltro] = useState<Cor | "todas" | "notas">("todas");
  const [editando, setEditando] = useState<string | null>(null);

  const visiveis = grifos.filter((g) =>
    filtro === "todas" ? true : filtro === "notas" ? Boolean(g.note) : g.color === filtro,
  );

  if (grifos.length === 0) {
    return (
      <p className="mt-2 text-[13px] leading-relaxed text-(--l-tinta-2)">
        Nada grifado ainda. Selecione um trecho do livro e escolha uma cor —
        tudo que você marcar aparece aqui.
      </p>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Filtro ativo={filtro === "todas"} aoClicar={() => setFiltro("todas")}>
          Todos {grifos.length}
        </Filtro>
        {CORES.map((c) => {
          const n = grifos.filter((g) => g.color === c.cor).length;
          if (n === 0) return null;
          return (
            <Filtro
              key={c.cor}
              ativo={filtro === c.cor}
              aoClicar={() => setFiltro(c.cor)}
              rotulo={`Só ${c.nome.toLowerCase()}`}
            >
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ background: c.fundo }}
              />
              {n}
            </Filtro>
          );
        })}
        <Filtro ativo={filtro === "notas"} aoClicar={() => setFiltro("notas")}>
          Com nota
        </Filtro>
        <button
          type="button"
          onClick={aoExportar}
          title="Baixar o caderno em Markdown"
          className="ml-auto flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold text-(--l-realce-tinta) hover:bg-(--l-realce)"
        >
          <Download className="size-3.5" aria-hidden="true" /> Exportar
        </button>
      </div>

      <ol className="space-y-3">
        {visiveis.map((g) => (
          <li key={g.id} className="group rounded-lg border border-(--l-fio) p-3">
            <div className="mb-1.5 flex items-center gap-2 text-[11px] text-(--l-tinta-2)">
              <button
                type="button"
                onClick={() => irPara(g)}
                className="font-semibold hover:text-(--l-realce-tinta) hover:underline"
              >
                {rotulo(g)}
              </button>
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => setEditando(editando === g.id ? null : g.id)}
                aria-label={g.note ? "Editar nota" : "Escrever nota"}
                title={g.note ? "Editar nota" : "Escrever nota"}
                className="leitor-icone size-6.5"
              >
                <StickyNote className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => aoApagar(g)}
                aria-label="Apagar grifo"
                title="Apagar grifo"
                className="leitor-icone size-6.5 hover:text-perigo"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <button type="button" onClick={() => irPara(g)} className="block text-left">
              <span
                className={`text-[13px] leading-relaxed [box-decoration-break:clone] ${
                  g.color === "nota"
                    ? "text-(--l-tinta) underline decoration-(--caneta-nota) decoration-dotted decoration-[1.5px] underline-offset-3"
                    : "text-[#1f2430]"
                }`}
                style={{
                  background: FUNDO[g.color],
                  padding: "1px 3px",
                  borderRadius: "3px 8px 4px 9px / 7px 3px 8px 4px",
                }}
              >
                {g.texto}
              </span>
            </button>

            {editando === g.id ? (
              <textarea
                autoFocus
                defaultValue={g.note ?? ""}
                aria-label="Nota"
                placeholder="escreve aqui…"
                rows={3}
                onBlur={(e) => {
                  aoNota(g, e.target.value.trim());
                  setEditando(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setEditando(null);
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.currentTarget.blur();
                  }
                }}
                className="post-it font-mao mt-2.5 block w-full resize-none rounded-[3px] text-[18px] leading-[1.15] text-acento-forte outline-none"
              />
            ) : (
              g.note && (
                <p className="t-mao mt-2 block text-[18px] leading-tight whitespace-pre-wrap">
                  {g.note}
                </p>
              )
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Filtro({
  ativo,
  aoClicar,
  rotulo,
  children,
}: {
  ativo: boolean;
  aoClicar: () => void;
  rotulo?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={rotulo}
      onClick={aoClicar}
      className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] tabular-nums ${
        ativo
          ? "border-(--acento) bg-(--l-realce) font-semibold text-(--l-realce-tinta)"
          : "border-(--l-fio) text-(--l-tinta-2) hover:text-(--l-tinta)"
      }`}
    >
      {children}
    </button>
  );
}
