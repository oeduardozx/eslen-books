"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/// A meta do ano, editável no lugar: clicar no número vira campo.
export default function MetaAnual({ meta }: { meta: number }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(String(meta));

  async function salvar() {
    const numero = Number(valor);
    setEditando(false);

    if (!Number.isInteger(numero) || numero < 1 || numero === meta) {
      setValor(String(meta));
      return;
    }

    await fetch("/api/meta", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ annualGoal: numero }),
    }).catch(() => {});
    router.refresh();
  }

  if (editando) {
    return (
      <input
        className="w-14 rounded-md border border-fio-forte bg-papel-cartao px-1.5 py-0.5 text-right text-[12px] text-tinta tabular-nums focus-visible:border-acento focus-visible:ring-2 focus-visible:ring-acento/40 focus-visible:outline-none"
        type="number"
        min={1}
        max={999}
        autoFocus
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === "Enter") salvar();
          if (e.key === "Escape") {
            setValor(String(meta));
            setEditando(false);
          }
        }}
        aria-label="Meta anual de livros"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditando(true)}
      title="Mudar a meta do ano"
      className="t-meta rounded-sm text-tinta-2 hover:text-tinta focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none"
    >
      meta:{" "}
      <span className="border-b border-dotted border-fio-forte font-semibold text-tinta tabular-nums">
        {meta} livros
      </span>
    </button>
  );
}
