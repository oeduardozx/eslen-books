"use client";

import { useRef, useState } from "react";
import { partesDaLacuna, type Cartao } from "@/lib/flashcards";

/// A frente do cartão num texto só: na lacuna, o trecho escondido vira "[…]".
export function FrenteCurta({ cartao }: { cartao: Pick<Cartao, "tipo" | "frente"> }) {
  if (cartao.tipo !== "lacuna") return <>{cartao.frente}</>;
  const { antes, depois } = partesDaLacuna(cartao.frente);
  return (
    <>
      {antes}
      <span className="rounded bg-acento-fundo px-1.5 font-semibold text-acento-forte">[…]</span>
      {depois}
    </>
  );
}

/// Frente, verso e explicação de um cartão. Na lacuna, "Esconder a seleção"
/// põe o trecho escolhido entre {{ }}.
export function EditorCartao({
  inicial,
  aoSalvar,
  aoCancelar,
  comTipo = false,
}: {
  inicial: Pick<Cartao, "tipo" | "frente" | "verso" | "extra">;
  aoSalvar: (d: { tipo: string; frente: string; verso: string; extra: string | null }) => Promise<string | null>;
  aoCancelar: () => void;
  comTipo?: boolean;
}) {
  const [tipo, setTipo] = useState(inicial.tipo);
  const [frente, setFrente] = useState(inicial.frente);
  const [verso, setVerso] = useState(inicial.verso);
  const [extra, setExtra] = useState(inicial.extra ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const areaFrente = useRef<HTMLTextAreaElement>(null);

  const campo =
    "w-full resize-y rounded-md border border-fio-forte bg-papel-cartao px-2.5 py-2 text-[13px] leading-snug text-tinta outline-none focus:border-acento focus:ring-3 focus:ring-acento/30";

  function esconderSelecao(el: HTMLTextAreaElement | null) {
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    if (a === b) return setErro("Selecione na frase o trecho que deve sumir.");
    const limpo = frente.replace(/\{\{([\s\S]+?)\}\}/g, "$1");
    const desloca = (i: number) => i - (frente.slice(0, i).match(/\{\{|\}\}/g)?.length ?? 0) * 2;
    const [x, y] = [desloca(a), desloca(b)];
    setFrente(`${limpo.slice(0, x)}{{${limpo.slice(x, y)}}}${limpo.slice(y)}`);
    setErro(null);
  }

  return (
    <form
      className="space-y-2.5"
      onSubmit={async (e) => {
        e.preventDefault();
        setSalvando(true);
        const r = await aoSalvar({ tipo, frente, verso, extra: extra.trim() || null });
        setSalvando(false);
        setErro(r);
      }}
    >
      {comTipo && (
        <div className="flex gap-1.5">
          {(
            [
              ["basica", "Pergunta e resposta"],
              ["lacuna", "Lacuna"],
            ] as const
          ).map(([v, r]) => (
            <button
              key={v}
              type="button"
              aria-pressed={tipo === v}
              onClick={() => setTipo(v)}
              className={`rounded-full border px-3 py-1 text-[12px] ${
                tipo === v
                  ? "border-acento bg-acento-fundo font-semibold text-acento-forte"
                  : "border-fio-forte/60 text-tinta-2 hover:text-tinta"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      )}
      <label className="block">
        <span className="t-meta text-tinta-2">{tipo === "lacuna" ? "Frase" : "Pergunta"}</span>
        <textarea
          ref={areaFrente}
          value={frente}
          onChange={(e) => setFrente(e.target.value)}
          rows={2}
          autoFocus
          className={campo}
          placeholder={
            tipo === "lacuna"
              ? "Um hábito dura quando vira {{parte da identidade}}."
              : "Por que…?"
          }
        />
      </label>
      {tipo === "lacuna" ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => esconderSelecao(areaFrente.current)}
          className="rounded-full border border-fio-forte/60 px-3 py-1 text-[12px] text-tinta hover:border-acento hover:text-acento-forte"
        >
          Esconder a seleção
        </button>
      ) : (
        <label className="block">
          <span className="t-meta text-tinta-2">Resposta</span>
          <textarea value={verso} onChange={(e) => setVerso(e.target.value)} rows={2} className={campo} />
        </label>
      )}
      <label className="block">
        <span className="t-meta text-tinta-2">Explicação (opcional)</span>
        <textarea value={extra} onChange={(e) => setExtra(e.target.value)} rows={1} className={campo} />
      </label>
      {erro && (
        <p role="alert" className="t-meta text-perigo">
          {erro}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={aoCancelar}
          className="rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-barra hover:text-tinta"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={salvando || !frente.trim()}
          className="rounded-full bg-acento px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-acento-forte disabled:opacity-50"
        >
          {salvando ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}
