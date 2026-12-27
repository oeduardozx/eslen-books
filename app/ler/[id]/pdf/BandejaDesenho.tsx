"use client";

import { Eraser, Highlighter, Type, Undo2 } from "lucide-react";
import {
  CANETAS,
  ESPESSURAS,
  MARCA_TEXTO,
  type Ferramenta,
} from "./desenho";

/// A bandeja do modo desenho, logo abaixo da barra: canetas, espessura,
/// marca-texto livre, texto solto, borracha, desfazer e "pronto".
export default function BandejaDesenho({
  ferramenta,
  aoFerramenta,
  podeDesfazer,
  desfazer,
  limparPagina,
  pronto,
}: {
  ferramenta: Ferramenta;
  aoFerramenta: (f: Ferramenta) => void;
  podeDesfazer: boolean;
  desfazer: () => void;
  limparPagina: () => void;
  pronto: () => void;
}) {
  const corDaCaneta =
    ferramenta.tipo === "caneta" || ferramenta.tipo === "texto"
      ? ferramenta.cor
      : CANETAS[0].cor;
  const espessura = ferramenta.tipo === "caneta" ? ferramenta.espessura : ESPESSURAS[0].valor;

  const icone = (ativo: boolean) =>
    `leitor-icone size-8 ${ativo ? "!bg-(--l-realce) !text-(--l-realce-tinta)" : ""}`;

  return (
    <div
      role="toolbar"
      aria-label="Desenhar na página"
      className="leitor-cartao entrada absolute top-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5"
    >
      {CANETAS.map((c) => (
        <button
          key={c.cor}
          type="button"
          aria-label={`Caneta ${c.nome.toLowerCase()}`}
          title={`Caneta ${c.nome.toLowerCase()}`}
          aria-pressed={ferramenta.tipo === "caneta" && ferramenta.cor === c.cor}
          onClick={() => aoFerramenta({ tipo: "caneta", cor: c.cor, espessura })}
          className="flex size-8 items-center justify-center rounded-full"
        >
          <span
            className={`size-5 rounded-full ring-offset-2 ring-offset-(--l-cartao) ${
              ferramenta.tipo === "caneta" && ferramenta.cor === c.cor
                ? "ring-2 ring-(--acento)"
                : ""
            }`}
            style={{ background: c.cor }}
          />
        </button>
      ))}

      <span aria-hidden="true" className="mx-1 h-5 w-px bg-(--l-fio)" />

      {ESPESSURAS.map((e) => (
        <button
          key={e.valor}
          type="button"
          aria-label={`Traço ${e.nome.toLowerCase()}`}
          title={`Traço ${e.nome.toLowerCase()}`}
          aria-pressed={ferramenta.tipo === "caneta" && ferramenta.espessura === e.valor}
          onClick={() =>
            aoFerramenta({ tipo: "caneta", cor: corDaCaneta, espessura: e.valor })
          }
          className={icone(ferramenta.tipo === "caneta" && ferramenta.espessura === e.valor)}
        >
          <span
            className="rounded-full bg-current"
            style={{ width: 4 + e.valor * 2, height: 4 + e.valor * 2 }}
          />
        </button>
      ))}

      <span aria-hidden="true" className="mx-1 h-5 w-px bg-(--l-fio)" />

      <button
        type="button"
        aria-label="Marca-texto livre"
        title="Marca-texto livre"
        aria-pressed={ferramenta.tipo === "marca"}
        onClick={() =>
          aoFerramenta({
            tipo: "marca",
            cor: MARCA_TEXTO.cor,
            espessura: MARCA_TEXTO.espessura,
          })
        }
        className={icone(ferramenta.tipo === "marca")}
      >
        <Highlighter className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Escrever na página"
        title="Escrever na página"
        aria-pressed={ferramenta.tipo === "texto"}
        onClick={() => aoFerramenta({ tipo: "texto", cor: corDaCaneta })}
        className={icone(ferramenta.tipo === "texto")}
      >
        <Type className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Borracha"
        title="Borracha: passe por cima do traço"
        aria-pressed={ferramenta.tipo === "borracha"}
        onClick={() => aoFerramenta({ tipo: "borracha" })}
        className={icone(ferramenta.tipo === "borracha")}
      >
        <Eraser className="size-4" aria-hidden="true" />
      </button>

      <span aria-hidden="true" className="mx-1 h-5 w-px bg-(--l-fio)" />

      <button
        type="button"
        aria-label="Desfazer"
        title="Desfazer (Ctrl+Z)"
        disabled={!podeDesfazer}
        onClick={desfazer}
        className="leitor-icone size-8"
      >
        <Undo2 className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={limparPagina}
        className="rounded-full px-2.5 py-1.5 text-[12px] whitespace-nowrap text-(--l-tinta-2) hover:bg-(--l-realce) hover:text-(--l-tinta)"
      >
        Limpar página
      </button>
      <button
        type="button"
        onClick={pronto}
        className="rounded-full bg-(--acento) px-3.5 py-1.5 text-[12px] font-semibold text-white"
      >
        Pronto
      </button>
    </div>
  );
}
