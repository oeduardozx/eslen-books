"use client";

import { AlignJustify, AlignLeft, Minus, Plus } from "lucide-react";
import {
  LETRAS,
  PESOS,
  type Alinhamento,
  type Entrelinha,
  type LetraEpub,
  type Margem,
  type Peso,
  type Tema,
} from "../preferencias";

/// Cada botão mostra o próprio tema, com cores fixas — e com `!`, porque o
/// `.leitor-chip` pinta o texto com a tinta do tema atual, e no escuro o
/// "Claro" ficaria branco no branco.
const TEMAS: { tema: Tema; rotulo: string; estilo: string }[] = [
  { tema: "claro", rotulo: "Claro", estilo: "bg-white !text-[#1f2430]" },
  { tema: "sepia", rotulo: "Sépia", estilo: "bg-[#f4ecd8] !text-[#3b3426]" },
  { tema: "escuro", rotulo: "Escuro", estilo: "bg-[#1f2023] !text-[#e7e7ea]" },
];

/// Três linhas com o espaço entre elas: o desenho da entrelinha.
function IconeEntrelinha({ vao }: { vao: number }) {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto size-4" aria-hidden="true">
      {[-1, 0, 1].map((k) => (
        <line key={k} x1="2" x2="14" y1={8 + k * vao} y2={8 + k * vao} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/// Uma folha com o texto mais ou menos afastado das bordas.
function IconeMargem({ recuo }: { recuo: number }) {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto size-4" aria-hidden="true">
      <rect x="1" y="1.5" width="14" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      {[5.5, 8, 10.5].map((y) => (
        <line key={y} x1={2.5 + recuo} x2={13.5 - recuo} y1={y} y2={y} stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      ))}
    </svg>
  );
}

export type Texto = {
  letra: LetraEpub;
  aoLetra: (v: LetraEpub) => void;
  entrelinha: Entrelinha;
  aoEntrelinha: (v: Entrelinha) => void;
  margem: Margem;
  aoMargem: (v: Margem) => void;
  alinhamento: Alinhamento;
  aoAlinhamento: (v: Alinhamento) => void;
  peso: Peso;
  aoPeso: (v: Peso) => void;
};

/// O jeito do texto, só no EPUB: letra, entrelinha, margem e alinhamento.
function EscolhasDoTexto({ texto }: { texto: Texto }) {
  const entrelinhas: [Entrelinha, string, number][] = [
    ["justa", "justa", 2.5],
    ["media", "média", 4],
    ["solta", "solta", 5.5],
  ];
  const margens: [Margem, string, number][] = [
    ["estreita", "estreita", 0],
    ["media", "média", 1.5],
    ["larga", "larga", 3],
  ];
  return (
    <>
      <p className="mb-1.5 text-(--l-tinta-2)">Letra</p>
      <div className="mb-3.5 grid grid-cols-2 gap-1.5">
        {(Object.keys(LETRAS) as LetraEpub[]).map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={texto.letra === l}
            onClick={() => texto.aoLetra(l)}
            className="leitor-chip text-[13px]"
            style={{ fontFamily: LETRAS[l].familia || undefined }}
          >
            {LETRAS[l].rotulo}
          </button>
        ))}
      </div>

      <div className="mb-3.5 grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1.5 text-(--l-tinta-2)">Entrelinha</p>
          <div className="flex gap-1">
            {entrelinhas.map(([valor, nome, vao]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={texto.entrelinha === valor}
                aria-label={`Entrelinha ${nome}`}
                title={`Entrelinha ${nome}`}
                onClick={() => texto.aoEntrelinha(valor)}
                className="leitor-chip"
              >
                <IconeEntrelinha vao={vao} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-(--l-tinta-2)">Margem</p>
          <div className="flex gap-1">
            {margens.map(([valor, nome, recuo]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={texto.margem === valor}
                aria-label={`Margem ${nome}`}
                title={`Margem ${nome}`}
                onClick={() => texto.aoMargem(valor)}
                className="leitor-chip"
              >
                <IconeMargem recuo={recuo} />
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="mb-1.5 text-(--l-tinta-2)">Negrito</p>
      <div className="mb-3.5 flex gap-1.5">
        {(
          [
            ["normal", "Normal"],
            ["medio", "Médio"],
            ["forte", "Forte"],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={texto.peso === valor}
            onClick={() => texto.aoPeso(valor)}
            className="leitor-chip text-[13px]"
            style={{ WebkitTextStroke: PESOS[valor] || undefined }}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <div className="mb-3.5 flex gap-1.5">
        {(
          [
            ["justificado", "Justificado", AlignJustify],
            ["esquerda", "À esquerda", AlignLeft],
          ] as const
        ).map(([valor, rotulo, Icone]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={texto.alinhamento === valor}
            onClick={() => texto.aoAlinhamento(valor)}
            className="leitor-chip flex items-center justify-center gap-1.5"
          >
            <Icone className="size-3.5" aria-hidden="true" />
            {rotulo}
          </button>
        ))}
      </div>
    </>
  );
}

/// O menu "Aa": tema, tamanho (zoom no PDF, letra no EPUB), o jeito do texto
/// (no EPUB), jeito de ler e os confortos — modo foco e, no PDF, a mão para
/// arrastar.
export default function Aparencia({
  tema,
  aoTema,
  tamanho,
  texto,
  modos,
  foco,
  aoFoco,
  mao,
}: {
  tema: Tema;
  aoTema: (t: Tema) => void;
  tamanho: {
    rotulo: string;
    valor: string;
    diminuir: () => void;
    aumentar: () => void;
    dica?: string;
  };
  texto?: Texto;
  modos?: {
    atual: string;
    opcoes: { valor: string; rotulo: string }[];
    aoMudar: (v: string) => void;
  };
  foco: boolean;
  aoFoco: (v: boolean) => void;
  mao?: { ativa: boolean; aoMudar: (v: boolean) => void };
}) {
  return (
    <div
      role="dialog"
      aria-label="Aparência"
      className={`leitor-cartao absolute top-13 right-2 z-40 max-h-[calc(100%-4rem)] overflow-y-auto rounded-xl p-3.5 text-[12px] folha-celular max-sm:fixed max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[80dvh] max-sm:w-full max-sm:rounded-b-none max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))] max-sm:text-[13px] ${texto ? "w-76" : "w-68"}`}
    >
      <p className="mb-1.5 text-(--l-tinta-2)">Tema</p>
      <div className="mb-3.5 flex gap-1.5">
        {TEMAS.map((t) => (
          <button
            key={t.tema}
            type="button"
            aria-pressed={tema === t.tema}
            onClick={() => aoTema(t.tema)}
            className={`leitor-chip ${t.estilo}`}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      <p className="mb-1.5 flex justify-between text-(--l-tinta-2)">
        {tamanho.rotulo}
        {tamanho.dica && <span className="max-sm:hidden">{tamanho.dica}</span>}
      </p>
      <div className="mb-3.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={tamanho.diminuir}
          aria-label={`Diminuir ${tamanho.rotulo.toLowerCase()}`}
          className="leitor-chip flex max-w-10 items-center justify-center"
        >
          <Minus className="size-3.5" aria-hidden="true" />
        </button>
        <span className="flex-1 text-center tabular-nums">{tamanho.valor}</span>
        <button
          type="button"
          onClick={tamanho.aumentar}
          aria-label={`Aumentar ${tamanho.rotulo.toLowerCase()}`}
          className="leitor-chip flex max-w-10 items-center justify-center"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {texto && <EscolhasDoTexto texto={texto} />}

      {modos && (
        <>
          <p className="mb-1.5 text-(--l-tinta-2)">Como ler</p>
          <div className="mb-3.5 flex gap-1.5">
            {modos.opcoes.map((m) => (
              <button
                key={m.valor}
                type="button"
                aria-pressed={modos.atual === m.valor}
                onClick={() => modos.aoMudar(m.valor)}
                className="leitor-chip"
              >
                {m.rotulo}
              </button>
            ))}
          </div>
        </>
      )}

      <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
        <span>
          Esconder as barras enquanto leio
          <span className="block text-[11px] text-(--l-tinta-2)">
            <span className="max-sm:hidden">voltam quando o mouse chega na borda</span>
            <span className="sm:hidden">um toque no meio da página mostra e esconde</span>
          </span>
        </span>
        <input
          type="checkbox"
          checked={foco}
          onChange={(e) => aoFoco(e.target.checked)}
          className="size-4 accent-(--acento)"
        />
      </label>

      {mao && (
        <label className="mt-1 flex cursor-pointer items-center justify-between gap-3 py-1">
          <span>
            Mão para arrastar a página
            <span className="block text-[11px] text-(--l-tinta-2)">
              bom com zoom alto; desliga a seleção de texto
            </span>
          </span>
          <input
            type="checkbox"
            checked={mao.ativa}
            onChange={(e) => mao.aoMudar(e.target.checked)}
            className="size-4 accent-(--acento)"
          />
        </label>
      )}
    </div>
  );
}
