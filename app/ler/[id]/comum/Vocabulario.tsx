"use client";

import { Check, Layers, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Vocabulo } from "./palavras";

/// A aba "Palavras" da gaveta: as palavras consultadas no dicionário neste
/// livro, com a frase em que estavam e o sentido. Tocar leva ao lugar;
/// "virar cartão" manda para os flashcards do estudo.
export default function Vocabulario({
  livroId,
  irPara,
}: {
  livroId: string;
  /// Leva ao lugar da palavra (CFI no EPUB, página no PDF).
  irPara: (location: string) => void;
}) {
  const [palavras, setPalavras] = useState<Vocabulo[] | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/livros/${livroId}/vocabulario`)
      .then((r) => r.json() as Promise<Vocabulo[]>)
      .then((lista) => {
        if (vivo) setPalavras(lista);
      })
      .catch(() => {
        if (vivo) setPalavras([]);
      });
    return () => {
      vivo = false;
    };
  }, [livroId]);

  async function virarCartao(v: Vocabulo) {
    const r = await fetch(`/api/livros/${livroId}/vocabulario`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: v.id }),
    }).catch(() => null);
    if (r?.ok) {
      const atualizado = (await r.json()) as Vocabulo;
      setPalavras((l) => l?.map((x) => (x.id === v.id ? atualizado : x)) ?? null);
    }
  }

  async function tirar(v: Vocabulo) {
    setPalavras((l) => l?.filter((x) => x.id !== v.id) ?? null);
    await fetch(`/api/livros/${livroId}/vocabulario?id=${v.id}`, { method: "DELETE" }).catch(() => {});
  }

  if (palavras === null) return <p className="text-[13px] text-(--l-tinta-2)">Carregando…</p>;
  if (palavras.length === 0) {
    return (
      <p className="text-[13px] leading-relaxed text-(--l-tinta-2)">
        Nenhuma palavra ainda. Selecione uma palavra no livro e toque em
        &ldquo;Dicionário&rdquo;: ela fica guardada aqui, com a frase em que
        apareceu.
      </p>
    );
  }

  return (
    <ul className="space-y-1">
      {palavras.map((v) => (
        <li key={v.id} className="group rounded-lg px-2 py-2 hover:bg-(--l-realce)">
          <button
            type="button"
            onClick={() => v.location && irPara(v.location)}
            className="block w-full text-left"
          >
            <span className="block text-[14px] font-bold">{v.palavra}</span>
            {v.definicao && (
              <span className="mt-0.5 block text-[12.5px] leading-snug">{v.definicao}</span>
            )}
            {v.frase && (
              <span className="mt-1 block text-[12px] leading-snug text-(--l-tinta-2) italic">
                “{v.frase}”
              </span>
            )}
          </button>
          <span className="mt-1.5 flex items-center gap-1">
            {v.cartaoId ? (
              <span className="flex items-center gap-1 text-[11.5px] text-(--l-tinta-2)">
                <Check className="size-3.5" aria-hidden="true" />
                virou cartão
              </span>
            ) : (
              <button
                type="button"
                onClick={() => virarCartao(v)}
                className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] text-(--l-tinta-2) hover:text-(--l-tinta)"
              >
                <Layers className="size-3.5" aria-hidden="true" />
                virar cartão
              </button>
            )}
            <button
              type="button"
              onClick={() => tirar(v)}
              aria-label={`Tirar “${v.palavra}” do vocabulário`}
              title="Tirar da lista"
              className="leitor-icone ml-auto size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
