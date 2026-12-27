"use client";

import { Maximize2, Minimize2, Minus, Plus, Scan, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Markmap } from "markmap-view";
import type { INode } from "markmap-common";

/// Uma cor por ramo principal, as canetas do caderno.
const CORES = [
  "#2d5bd1",
  "#287042",
  "#c26a1f",
  "#b0417a",
  "#6b4fbf",
  "#0f7c8a",
  "#8a6d1f",
  "#c2413a",
];

const semAcento = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR");

/// Todos os tópicos do mapa, cada um com o caminho de ancestrais.
function percorrer(raiz: INode, fazer: (no: INode, ancestrais: INode[]) => void) {
  const visitar = (no: INode, ancestrais: INode[]) => {
    fazer(no, ancestrais);
    for (const filho of no.children ?? []) visitar(filho, [...ancestrais, no]);
  };
  visitar(raiz, []);
}

/// O mapa mental desenhado a partir do Markdown (títulos e tópicos
/// aninhados). Para mexer sem brigar com ele:
///
/// - a roda do mouse (ou dois dedos no touchpad) move o mapa, como no Figma;
///   Ctrl + roda (ou pinça) dá zoom — a roda sozinha dando zoom era o que
///   mais atrapalhava;
/// - clicar no texto de um tópico abre ou fecha o ramo (antes só a bolinha);
///   clique duplo centraliza;
/// - "1 2 3 tudo" abre o mapa até aquele nível de uma vez;
/// - a busca acha um tópico, abre o caminho até ele e centraliza;
/// - tela cheia (F), + e − para zoom, 0 para caber na tela.
export default function MapaMental({ markdown, titulo }: { markdown: string; titulo?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<Markmap | null>(null);
  const [cheia, setCheia] = useState(false);
  const [nivel, setNivel] = useState<number | null>(2);
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState<{ total: number; atual: number }>({ total: 0, atual: 0 });

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ Transformer }, { Markmap }] = await Promise.all([
        import("markmap-lib"),
        import("markmap-view"),
      ]);
      if (!vivo || !svg.current) return;
      const { root } = new Transformer().transform(markdown);
      mapa.current?.destroy();
      // Nasce já montado (duração 0) e só anima depois, ao abrir e fechar
      // ramos: num mapa de livro inteiro, a entrada "voando" do centro
      // demorava e embaralhava a leitura.
      const mm = Markmap.create(svg.current, {
        autoFit: false,
        duration: 0,
        maxWidth: 300,
        initialExpandLevel: 2,
        spacingVertical: 10,
        spacingHorizontal: 90,
        paddingX: 10,
        scrollForPan: true,
        maxInitialScale: 1.4,
        color: (no) => {
          // Ramo principal = segundo número do caminho ("1.3.7" → 3).
          const ramo = Number(no.state?.path?.split(".")[1] ?? 0);
          return no.state?.depth === 0 ? "#1f2430" : CORES[ramo % CORES.length];
        },
        lineWidth: (no) => Math.max(1.4, 3.2 - (no.state?.depth ?? 0) * 0.6),
      });
      mapa.current = mm;
      await mm.setData(root);
      await mm.fit();
      if (vivo) mm.setOptions({ duration: 300 });
    })();
    return () => {
      vivo = false;
      mapa.current?.destroy();
      mapa.current = null;
    };
  }, [markdown]);

  /// Abre tudo até o nível `n` (1 = só os ramos principais); `null` abre tudo.
  const abrirAte = useCallback(async (n: number | null) => {
    const mm = mapa.current;
    const raiz = mm?.state.data;
    if (!mm || !raiz) return;
    setNivel(n);
    percorrer(raiz, (no) => {
      const fechar = n !== null && (no.state?.depth ?? 0) >= n && (no.children?.length ?? 0) > 0;
      no.payload = { ...no.payload, fold: fechar ? 1 : 0 };
    });
    await mm.renderData();
    await mm.fit();
  }, []);

  /// Vai para o i-ésimo tópico que bate com a busca: abre o caminho até ele,
  /// centraliza e marca.
  const irParaAchado = useCallback(async (termo: string, i: number) => {
    const mm = mapa.current;
    const raiz = mm?.state.data;
    const q = semAcento(termo.trim());
    if (!mm || !raiz || !q) {
      setAchados({ total: 0, atual: 0 });
      await mm?.setHighlight(null);
      return;
    }
    const lista: { no: INode; ancestrais: INode[] }[] = [];
    percorrer(raiz, (no, ancestrais) => {
      if (semAcento(no.content).includes(q)) lista.push({ no, ancestrais });
    });
    if (!lista.length) {
      setAchados({ total: 0, atual: 0 });
      await mm.setHighlight(null);
      return;
    }
    const k = ((i % lista.length) + lista.length) % lista.length;
    const { no, ancestrais } = lista[k];
    let mudou = false;
    for (const a of ancestrais) {
      if (a.payload?.fold) {
        a.payload = { ...a.payload, fold: 0 };
        mudou = true;
      }
    }
    if (mudou) await mm.renderData();
    await mm.centerNode(no);
    await mm.setHighlight(no);
    setAchados({ total: lista.length, atual: k });
  }, []);

  // Clique no texto do tópico abre/fecha o ramo; clique duplo centraliza.
  // Arrastar para mover não conta como clique.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    let inicio: { x: number; y: number } | null = null;
    const no = (e: Event) => {
      const g = (e.target as Element).closest("g.markmap-node") as
        | (SVGGElement & { __data__?: INode })
        | null;
      return g?.__data__ ?? null;
    };
    const baixou = (e: PointerEvent) => {
      inicio = { x: e.clientX, y: e.clientY };
    };
    const clicou = async (e: MouseEvent) => {
      if ((e.target as Element).closest("circle")) return; // a bolinha já faz isso
      if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 4) return;
      const d = no(e);
      const mm = mapa.current;
      if (!mm || !d?.children?.length) return;
      const abrindo = Boolean(d.payload?.fold);
      await mm.toggleNode(d);
      // Ramo aberto: o mapa desliza até os filhos, que nasciam fora da tela.
      if (abrindo) await mm.centerNode(d.children[Math.floor(d.children.length / 2)]);
    };
    const duplo = (e: MouseEvent) => {
      const d = no(e);
      if (d) mapa.current?.centerNode(d);
    };
    el.addEventListener("pointerdown", baixou);
    el.addEventListener("click", clicou);
    el.addEventListener("dblclick", duplo);
    return () => {
      el.removeEventListener("pointerdown", baixou);
      el.removeEventListener("click", clicou);
      el.removeEventListener("dblclick", duplo);
    };
  }, []);

  // Tela cheia muda o tamanho: o mapa se reajusta, e a página por baixo
  // para de rolar.
  useEffect(() => {
    const t = window.setTimeout(() => mapa.current?.fit(), 60);
    const antes = document.body.style.overflow;
    if (cheia) document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = antes;
    };
  }, [cheia]);

  // Atalhos quando o mapa está em foco (ou em tela cheia).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const dentro = caixa.current?.contains(document.activeElement) || cheia;
      if (!dentro || (e.target as HTMLElement).closest("input")) return;
      if (e.key === "Escape" && cheia) setCheia(false);
      else if (e.key === "f" || e.key === "F") setCheia((c) => !c);
      else if (e.key === "+" || e.key === "=") mapa.current?.rescale(1.25);
      else if (e.key === "-") mapa.current?.rescale(0.8);
      else if (e.key === "0") mapa.current?.fit();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cheia]);

  const botao =
    "flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta";

  return (
    <div
      ref={caixa}
      tabIndex={-1}
      className={
        cheia
          ? "fixed inset-0 z-50 flex flex-col bg-papel-cartao outline-none"
          : "relative flex h-[calc(100dvh-15rem)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-fio bg-papel-cartao outline-none"
      }
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-fio px-3 py-2">
        {cheia && titulo && (
          <p className="mr-2 max-w-[24rem] truncate text-[13px] font-extrabold text-tinta">{titulo}</p>
        )}
        <div role="group" aria-label="Abrir até o nível" className="flex items-center rounded-full bg-barra p-0.5">
          {([1, 2, 3, null] as const).map((n) => (
            <button
              key={n ?? "tudo"}
              type="button"
              aria-pressed={nivel === n}
              onClick={() => abrirAte(n)}
              title={n === null ? "Abrir tudo" : `Abrir até o nível ${n}`}
              className={`h-7 min-w-8 rounded-full px-2.5 text-[12px] tabular-nums ${
                nivel === n ? "bg-papel-cartao font-semibold text-tinta shadow-sm" : "text-tinta-2 hover:text-tinta"
              }`}
            >
              {n ?? "tudo"}
            </button>
          ))}
        </div>

        <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-barra px-3 text-tinta-2 sm:max-w-72">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              irParaAchado(e.target.value, 0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                irParaAchado(busca, achados.atual + (e.shiftKey ? -1 : 1));
              } else if (e.key === "Escape") {
                setBusca("");
                irParaAchado("", 0);
              }
            }}
            placeholder="achar um tópico"
            aria-label="Achar um tópico no mapa"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-tinta outline-none placeholder:text-tinta-2"
          />
          {busca && (
            <span className="shrink-0 text-[11px] tabular-nums">
              {achados.total ? `${achados.atual + 1}/${achados.total}` : "nada"}
            </span>
          )}
        </label>

        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" aria-label="Diminuir (−)" title="Diminuir (−)" className={botao} onClick={() => mapa.current?.rescale(0.8)}>
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Aumentar (+)" title="Aumentar (+)" className={botao} onClick={() => mapa.current?.rescale(1.25)}>
            <Plus className="size-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Caber na tela (0)" title="Caber na tela (0)" className={botao} onClick={() => mapa.current?.fit()}>
            <Scan className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={cheia ? "Sair da tela cheia (Esc)" : "Tela cheia (F)"}
            title={cheia ? "Sair da tela cheia (Esc)" : "Tela cheia (F)"}
            className={botao}
            onClick={() => setCheia((c) => !c)}
          >
            {cheia ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
          </button>
          {cheia && (
            <button type="button" aria-label="Fechar" className={botao} onClick={() => setCheia(false)}>
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <svg
        ref={svg}
        onPointerDown={() => caixa.current?.focus({ preventScroll: true })}
        className="mapa-mental min-h-0 w-full flex-1 cursor-grab active:cursor-grabbing"
        aria-label="Mapa mental"
        role="img"
      />
      <p className="pointer-events-none absolute bottom-2 left-3 rounded bg-papel-cartao/90 px-1.5 py-0.5 text-[11px] text-tinta-2">
        roda: mover · Ctrl + roda: zoom · clique no tópico: abre e fecha · duplo clique: centraliza
      </p>
    </div>
  );
}
