"use client";

import { Star } from "lucide-react";
import type { Arrasto } from "@/app/componentes/CapaNaGrade";
import { minutosDeLeitura, type ArtigoMesa, type CategoriaArtigo } from "./tipos";

export type Andamento = { palavras: number; naFila: boolean };

/// Um artigo na grade, como recorte: o grifo — a frase que a IA marcou como
/// a mais importante — em marca-texto, e o começo do texto. Artigo de vídeo
/// é igual: sem miniatura, ele se lê como texto próprio.
///
/// Clicar escolhe (a ficha da direita mostra), clique duplo abre. Em tela
/// estreita não há ficha, e um clique abre direto. Arrastar muda a ordem,
/// como as capas dos livros (metade esquerda: cai antes; direita: depois);
/// Alt + ← / → faz o mesmo pelo teclado.
export default function CartaoArtigo({
  artigo,
  categoria,
  selecionado,
  andamento,
  aoSelecionar,
  aoAbrir,
  aoRefazer,
  aoApagar,
  arrasto,
}: {
  artigo: ArtigoMesa;
  categoria: CategoriaArtigo | undefined;
  selecionado: boolean;
  andamento: Andamento | undefined;
  aoSelecionar: () => void;
  aoAbrir: () => void;
  aoRefazer: () => void;
  aoApagar: () => void;
  arrasto?: Arrasto;
}) {
  const gerando = artigo.estado === "gerando";
  const erro = artigo.estado === "erro";
  const texto = artigo.resumo || artigo.trecho;
  const lendo = !artigo.lido && artigo.progresso > 0.02;

  function clicar() {
    if (window.matchMedia("(min-width: 1024px)").matches) aoSelecionar();
    else aoAbrir();
  }

  const fonte =
    artigo.origem === "youtube"
      ? (artigo.autor ?? "YouTube")
      : artigo.origem === "texto"
        ? "texto colado"
        : "escrito por você";

  return (
    <li
      className={`relative transition-opacity ${selecionado ? "contorno-mao [--raio:12px]" : ""} ${
        arrasto?.arrastando ? "opacity-35" : ""
      }`}
      draggable={Boolean(arrasto)}
      onDragStart={(e) => {
        if (!arrasto) return;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", artigo.id);
        arrasto.aoIniciar();
      }}
      onDragOver={(e) => {
        if (!arrasto) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const r = e.currentTarget.getBoundingClientRect();
        arrasto.aoPassar(e.clientX < r.left + r.width / 2 ? "antes" : "depois");
      }}
      onDrop={(e) => {
        if (!arrasto) return;
        e.preventDefault();
        e.stopPropagation();
        arrasto.aoSoltar();
      }}
      onDragEnd={() => arrasto?.aoTerminar()}
    >
      {/* O risco azul onde o cartão vai cair, no meio do vão entre dois. */}
      {arrasto?.marcador && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 z-10 w-[3px] rotate-[1deg] rounded-full bg-acento ${
            arrasto.marcador === "antes" ? "-left-[12.5px]" : "-right-[12.5px]"
          }`}
        />
      )}
      <div
        role="button"
        tabIndex={0}
        data-artigo={artigo.id}
        aria-pressed={selecionado}
        aria-label={`${artigo.titulo}${gerando ? " (sendo escrito)" : ""}`}
        onClick={clicar}
        onDoubleClick={aoAbrir}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (arrasto && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
            e.preventDefault();
            arrasto.aoMover(e.key === "ArrowLeft" ? -1 : 1);
            return;
          }
          if (e.key === "Enter") aoAbrir();
          if (e.key === " ") {
            e.preventDefault();
            aoSelecionar();
          }
        }}
        title={arrasto ? "Arraste para mudar a ordem (ou Alt + ← →)" : undefined}
        className={`cartao-artigo group block p-0 outline-none focus-visible:ring-3 focus-visible:ring-acento/40 ${
          arrasto ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
        }`}
      >
        <div className="px-4 pt-3.5 pb-4">
          <p className="t-meta flex min-w-0 items-center gap-1.5 text-tinta-2">
            {categoria && (
              <>
                <span className="shrink-0 font-semibold text-margem-tinta">{categoria.nome}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="truncate">{fonte}</span>
          </p>

          <h3 className="mt-1.5 line-clamp-3 text-[16px] leading-snug font-extrabold tracking-[-0.01em] text-tinta group-hover:text-acento-forte">
            {artigo.titulo}
          </h3>

          {gerando ? (
            <div className="mt-3">
              <p className="t-mao text-[20px]">
                {andamento?.naFila ? "na fila…" : "escrevendo…"}
              </p>
              <div aria-hidden="true" className="mt-2 space-y-2">
                <span className="block h-2 w-full animate-pulse rounded bg-barra" />
                <span className="block h-2 w-11/12 animate-pulse rounded bg-barra" />
                <span className="block h-2 w-3/5 animate-pulse rounded bg-barra" />
              </div>
              <p className="t-meta mt-3 text-tinta-2" aria-live="polite">
                {andamento?.naFila
                  ? "esperando o artigo da frente terminar"
                  : andamento && andamento.palavras > 0
                    ? `${andamento.palavras.toLocaleString("pt-BR")} palavras até agora`
                    : artigo.origem === "youtube"
                      ? "lendo a legenda do vídeo"
                      : "lendo o texto"}
              </p>
            </div>
          ) : erro ? (
            <div className="mt-2">
              <p className="t-mao text-[20px] text-perigo">não deu ✗</p>
              <p className="t-meta mt-1.5 line-clamp-3 text-tinta-2">{artigo.erro}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    aoRefazer();
                  }}
                  className="rounded-full bg-acento px-3 py-1 text-[12px] font-semibold text-white hover:bg-acento-forte"
                >
                  Tentar de novo
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    aoApagar();
                  }}
                  className="rounded-full px-3 py-1 text-[12px] text-tinta-2 hover:bg-perigo-fundo hover:text-perigo"
                >
                  Apagar
                </button>
              </div>
            </div>
          ) : (
            <>
              {artigo.grifo && (
                <p className="mt-3 text-[13.5px] leading-[1.7] text-tinta">
                  <mark className="grifo-recorte">{artigo.grifo}</mark>
                </p>
              )}
              {texto && (
                <p
                  className={`mt-2 text-[13px] leading-relaxed text-tinta-2 ${
                    artigo.grifo ? "line-clamp-3" : "line-clamp-5"
                  }`}
                >
                  {texto}
                </p>
              )}

              {lendo && (
                <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-fio" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-acento"
                    style={{ width: `${Math.round(artigo.progresso * 100)}%` }}
                  />
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <p className="t-meta flex-1 text-tinta-2">
                  {artigo.palavras > 0 ? `${minutosDeLeitura(artigo.palavras)} min` : "vazio"}
                  {lendo && ` · ${Math.round(artigo.progresso * 100)}% lido`}
                  {` · ${artigo.quando}`}
                </p>
                {artigo.favorito && (
                  <Star
                    className="size-3.5 text-grifo-forte"
                    fill="currentColor"
                    aria-label="Favorito"
                  />
                )}
                {artigo.lido && <span className="t-mao text-[18px] text-verde">lido ✓</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
