"use client";

import {
  BookA,
  Copy,
  Languages,
  MessagesSquare,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { CORES, type Cor } from "./anotacoes";

/// A bolha que aparece em cima do texto selecionado (ou de um grifo
/// clicado): as quatro canetas, nota, dicionário, traduzir, perguntar ao
/// parceiro, copiar e — num grifo que já existe — apagar. Pequena e só com
/// ícones (o nome vai no title): grande, ela tapava o texto.
///
/// `ancora` é o retângulo da seleção na janela; a bolha fica acima dele,
/// ou abaixo quando não cabe, e nunca sai pelas laterais.
export default function Bolha({
  ancora,
  corAtual,
  aoCor,
  aoNota,
  aoDicionario,
  aoTraduzir,
  aoPerguntar,
  aoCopiar,
  aoApagar,
}: {
  ancora: DOMRect;
  corAtual?: Cor;
  aoCor: (c: Cor) => void;
  aoNota: () => void;
  aoDicionario?: () => void;
  aoTraduzir?: () => void;
  aoPerguntar: () => void;
  aoCopiar: () => void;
  aoApagar?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [posicao, setPosicao] = useState({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const margem = 8;
    const left = Math.min(
      Math.max(ancora.left + ancora.width / 2 - width / 2, margem),
      window.innerWidth - width - margem,
    );
    const acima = ancora.top - height - 6;
    const top = acima > 56 ? acima : ancora.bottom + 6;
    // Posição medida depois de desenhar: a largura depende dos botões.
    setPosicao({ left, top });
  }, [ancora]);

  const botao =
    "flex size-6 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white";

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Grifar e anotar"
      // Clicar na bolha não pode desfazer a seleção de texto.
      onMouseDown={(e) => e.preventDefault()}
      style={posicao}
      className="fixed z-50 flex items-center gap-0.5 rounded-full bg-[#1f2430] p-0.5 shadow-[0_4px_12px_-4px_rgb(0_0_0/0.4)]"
    >
      <div className="flex items-center gap-1 px-1">
        {CORES.map((c) => (
          <button
            key={c.cor}
            type="button"
            aria-label={`Grifar de ${c.nome.toLowerCase()}`}
            title={c.nome}
            aria-pressed={corAtual === c.cor}
            onClick={() => aoCor(c.cor)}
            style={{ background: c.fundo }}
            className={`size-3.5 rounded-full border transition-transform hover:scale-110 ${
              corAtual === c.cor ? "border-white" : "border-[#1f2430]"
            }`}
          />
        ))}
      </div>
      <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/20" />
      <button type="button" onClick={aoNota} className={botao} aria-label="Nota" title="Nota">
        <StickyNote className="size-3.5" aria-hidden="true" />
      </button>
      {aoDicionario && (
        <button type="button" onClick={aoDicionario} className={botao} aria-label="Dicionário" title="Dicionário">
          <BookA className="size-3.5" aria-hidden="true" />
        </button>
      )}
      {aoTraduzir && (
        <button type="button" onClick={aoTraduzir} className={botao} aria-label="Traduzir" title="Traduzir">
          <Languages className="size-3.5" aria-hidden="true" />
        </button>
      )}
      <button type="button" onClick={aoPerguntar} className={botao} aria-label="Perguntar" title="Perguntar">
        <MessagesSquare className="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={aoCopiar}
        aria-label="Copiar"
        title="Copiar"
        className={botao}
      >
        <Copy className="size-3.5" aria-hidden="true" />
      </button>
      {aoApagar && (
        <button
          type="button"
          onClick={aoApagar}
          aria-label="Apagar grifo"
          title="Apagar grifo"
          className={`${botao} hover:bg-[#c2413a]`}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
