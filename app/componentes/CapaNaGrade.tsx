"use client";

import { useRouter } from "next/navigation";
import { Ellipsis, Star } from "lucide-react";
import CapaGerada from "./CapaGerada";
import ImagemCapa from "./ImagemCapa";
import { posicao } from "@/lib/posicao";
import type { LivroMesa } from "./Mesa";

export type Lado = "antes" | "depois";

/// O que a mesa passa para a capa poder ser arrastada.
export type Arrasto = {
  arrastando: boolean;
  /// De que lado desta capa a arrastada vai cair — desenha o risco azul.
  marcador: Lado | null;
  aoIniciar: () => void;
  aoPassar: (lado: Lado) => void;
  aoSoltar: () => void;
  aoTerminar: () => void;
  /// Alt + ← / →: mover sem mouse.
  aoMover: (passo: -1 | 1) => void;
};

/// Uma capa na grade da mesa.
///
/// Clicar escolhe o livro — ele abre no painel da direita, com o "retomar"
/// e as ações. Clique duplo abre direto no leitor. Em tela estreita o painel
/// não existe, então ali um clique abre o livro. Em "Minha ordem", a capa se
/// arrasta para a frente ou para trás das outras.
export default function CapaNaGrade({
  livro,
  selecionado,
  aoSelecionar,
  aoFicha,
  arrasto,
}: {
  livro: LivroMesa;
  selecionado: boolean;
  aoSelecionar: () => void;
  /// No celular: abre a ficha do livro (o painel da direita não cabe).
  aoFicha?: () => void;
  arrasto?: Arrasto;
}) {
  const router = useRouter();
  const { porcentagem, concluido, emLeitura, meta } = posicao(livro);

  function abrir() {
    router.push(`/ler/${livro.id}`);
  }

  function clicar() {
    // Mesmo corte do painel (`lg`). Perguntado na hora do clique, não
    // guardado em estado: a janela pode ter mudado de largura.
    if (window.matchMedia("(min-width: 1024px)").matches) aoSelecionar();
    else abrir();
  }

  return (
    <li
      className={`relative flex flex-col transition-opacity ${
        arrasto?.arrastando ? "opacity-35" : ""
      }`}
      draggable={Boolean(arrasto)}
      onDragStart={(e) => {
        if (!arrasto) return;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", livro.id);
        arrasto.aoIniciar();
      }}
      onDragOver={(e) => {
        if (!arrasto) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        // Metade esquerda da capa: cai antes dela; direita: depois.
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
      {/* O risco azul onde a capa vai cair, no meio do vão entre duas. */}
      {arrasto?.marcador && (
        <span
          aria-hidden="true"
          className={`absolute top-0 z-10 h-[calc(100%-2.5rem)] w-[3px] rotate-[1.5deg] rounded-full bg-acento ${
            arrasto.marcador === "antes" ? "-left-[15.5px]" : "-right-[15.5px]"
          }`}
        />
      )}
      <button
        type="button"
        onClick={clicar}
        onDoubleClick={abrir}
        onKeyDown={(e) => {
          if (!arrasto || !e.altKey) return;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            arrasto.aoMover(-1);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            arrasto.aoMover(1);
          }
        }}
        aria-pressed={selecionado}
        title={arrasto ? "Arraste para mudar a ordem (ou Alt + ← →)" : undefined}
        className={`group relative text-left outline-none ${
          arrasto ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        {/* O escolhido ganha a caneta passando em volta, em vez de um
            contorno reto de interface. */}
        <span
          className={`relative block ${selecionado ? "contorno-mao" : ""}`}
        >
          {/* Sem subir nem girar ao passar o mouse: o movimento a cada capa
              incomodava ("fico agoniado"). */}
          <span
            className={`capa block ${
              selecionado
                ? ""
                : "group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-acento/50"
            }`}
          >
            {livro.temCapa ? (
              <ImagemCapa
                id={livro.id}
                preguicosa
                className="aspect-2/3 w-full object-cover"
              />
            ) : (
              <CapaGerada
                id={livro.id}
                titulo={livro.title}
                formato={livro.format}
              />
            )}
          </span>
        </span>

        {livro.favorite && (
          <Star
            aria-label="Favorito"
            className="pointer-events-none absolute top-1.5 right-1.5 size-3.5 text-grifo-forte drop-shadow-[0_1px_1px_rgba(31,36,48,.45)]"
            fill="currentColor"
          />
        )}

        {/* Uma linha para o título e uma para o autor, com reticências: as
            barras ficam alinhadas entre capas vizinhas. */}
        <span className="t-livro mt-3 block truncate text-tinta">
          {livro.title}
        </span>
        <span className="t-meta mt-0.5 block h-[1.4em] truncate text-tinta-2">
          {livro.author}
        </span>
      </button>

      <span className="mt-2 block h-[3px] w-full overflow-hidden rounded-full bg-fio">
        {(emLeitura || concluido) && (
          <span
            className={`block h-full rounded-full ${concluido ? "bg-verde" : "bg-acento"}`}
            style={{ width: concluido ? "100%" : `${porcentagem}%` }}
          />
        )}
      </span>

      {/* Terminar um livro é o momento em que a letra à mão aparece na grade:
          é comemoração, e comemoração se escreve, não se imprime. O resto é
          dado e fica em letra de forma. */}
      {concluido ? (
        <span className="t-mao mt-1.5 self-start text-[19px] text-verde">
          lido! ✓
        </span>
      ) : (
        // O e-book feito de um PDF tem a mesma capa que ele: a linha diz qual é qual.
        <p className="t-meta mt-2 pr-7 text-tinta-2 lg:pr-0">
          {livro.fluidoDe ? `e-book · ${meta}` : meta}
        </p>
      )}
      {aoFicha && (
        <button
          type="button"
          onClick={aoFicha}
          aria-label={`Ficha de ${livro.title}`}
          className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full text-tinta-2 active:bg-barra lg:hidden"
        >
          <Ellipsis className="size-4" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
