"use client";

import { Download, List, Network, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { PedidoIA, type Dados, type Fonte, type Livro } from "./Estudo";
import MapaMental from "./MapaMental";

type Props = {
  livro: Livro;
  capitulos: string[];
  temGrifos: boolean;
  pedir: (tipo: "mapa", fonte: Fonte, foco: string) => Promise<void>;
  ocupado: boolean;
  mapas: Dados["mapas"];
  aberto: string | null;
  abrir: (id: string | null) => void;
  aoMudar: () => Promise<void>;
};

/// Mapas mentais do livro: pedir um novo (de um capítulo, de páginas, do
/// livro inteiro ou dos grifos) e ver os que já foram feitos.
export default function Mapas(p: Props) {
  const selecionado = p.mapas.find((m) => m.id === p.aberto) ?? p.mapas[0] ?? null;
  const [markdown, setMarkdown] = useState<{ id: string; texto: string } | null>(null);
  const [comoTexto, setComoTexto] = useState(false);

  // Pelo id, não pelo objeto: a lista é recarregada a cada poucos segundos
  // enquanto há geração rodando, e o mapa aberto não precisa vir de novo.
  const idSelecionado = selecionado?.id;
  useEffect(() => {
    if (!idSelecionado) return;
    let vivo = true;
    fetch(`/api/mapas/${idSelecionado}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (vivo && m) setMarkdown({ id: m.id, texto: m.markdown });
      });
    return () => {
      vivo = false;
    };
  }, [idSelecionado]);

  async function apagar(id: string) {
    await fetch(`/api/mapas/${id}`, { method: "DELETE" });
    p.abrir(null);
    await p.aoMudar();
  }

  function baixar() {
    const svg = document.querySelector<SVGSVGElement>("svg.mapa-mental");
    if (!svg || !selecionado) return;
    const copia = svg.cloneNode(true) as SVGSVGElement;
    copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copia.setAttribute("style", "background:#fff");
    const blob = new Blob([copia.outerHTML], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Mapa — ${p.livro.title} — ${selecionado.titulo}.svg`.replace(/[\\/:*?"<>|]+/g, " ");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const texto = markdown && selecionado && markdown.id === selecionado.id ? markdown.texto : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="space-y-4">
        <PedidoIA
          livro={p.livro}
          capitulos={p.capitulos}
          temGrifos={p.temGrifos}
          rotulo="novo mapa mental"
          acao="Gerar mapa"
          ocupado={p.ocupado}
          focoPlaceholder="no que focar (opcional)"
          aoPedir={(fonte, foco) => p.pedir("mapa", fonte, foco)}
        />
        {p.mapas.length > 0 && (
          <ul className="space-y-1">
            {p.mapas.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => p.abrir(m.id)}
                  aria-current={selecionado?.id === m.id ? "true" : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left text-[13px] ${
                    selecionado?.id === m.id
                      ? "bg-acento-fundo font-semibold text-acento-forte"
                      : "text-tinta hover:bg-barra"
                  }`}
                >
                  <span className="line-clamp-2">{m.titulo}</span>
                  <span className="mt-0.5 block text-[11px] font-normal text-tinta-2">
                    {new Date(m.criadoEm).toLocaleDateString("pt-BR")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-w-0">
        {!selecionado ? (
          <div className="flex h-[50vh] flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-fio-forte/50 text-center">
            <Network className="size-8 text-tinta-3" aria-hidden="true" />
            <p className="t-mao mt-3 text-[24px]">nenhum mapa ainda</p>
            <p className="t-corpo mt-1 max-w-sm text-tinta-2">
              Escolha um capítulo (ou o livro inteiro) e peça o mapa: a IA lê o texto deste
              livro e organiza as ideias em ramos.
            </p>
          </div>
        ) : (
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 flex-1 text-[17px] font-extrabold text-tinta">
                {selecionado.titulo}
              </h2>
              <button
                type="button"
                onClick={() => setComoTexto((c) => !c)}
                aria-pressed={comoTexto}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-barra hover:text-tinta"
              >
                {comoTexto ? (
                  <>
                    <Network className="size-4" aria-hidden="true" /> Ver como mapa
                  </>
                ) : (
                  <>
                    <List className="size-4" aria-hidden="true" /> Ver como tópicos
                  </>
                )}
              </button>
              {!comoTexto && (
                <button
                  type="button"
                  onClick={baixar}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-barra hover:text-tinta"
                >
                  <Download className="size-4" aria-hidden="true" /> Baixar imagem
                </button>
              )}
              <button
                type="button"
                onClick={() => apagar(selecionado.id)}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-perigo-fundo hover:text-perigo"
              >
                <Trash2 className="size-4" aria-hidden="true" /> Apagar
              </button>
            </div>
            {!texto ? (
              <p className="t-meta py-10 text-center text-tinta-2">abrindo o mapa…</p>
            ) : comoTexto ? (
              <div className="texto-estudo rounded-xl border border-fio bg-papel-cartao p-6">
                <ReactMarkdown>{texto}</ReactMarkdown>
              </div>
            ) : (
              <MapaMental markdown={texto} titulo={selecionado.titulo} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
