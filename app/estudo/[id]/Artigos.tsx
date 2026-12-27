"use client";

import { FileText, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PedidoIA, type Dados, type Fonte, type Livro } from "./Estudo";

type Props = {
  livro: Livro;
  capitulos: string[];
  temGrifos: boolean;
  pedir: (tipo: "artigo", fonte: Fonte, foco: string) => Promise<void>;
  ocupado: boolean;
  artigos: Dados["artigos"];
  aberto: string | null;
};

const quando = (iso: string) => {
  const d = new Date(iso);
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias < 1) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
};

/// Os artigos do livro como cartões; cada um abre na página inteira do
/// editor. A IA pode escrever um rascunho para a pessoa reescrever.
export default function Artigos(p: Props) {
  const router = useRouter();
  const [pedindoRascunho, setPedindoRascunho] = useState(false);
  const [criando, setCriando] = useState(false);

  async function novo() {
    setCriando(true);
    const r = await fetch(`/api/livros/${p.livro.id}/artigos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: "Sem título" }),
    });
    if (!r.ok) {
      setCriando(false);
      return;
    }
    const criado = await r.json();
    router.push(`/estudo/${p.livro.id}/artigos/${criado.id}`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={novo}
          disabled={criando}
          className="flex h-9 items-center gap-1.5 rounded-full bg-acento px-4 text-[13px] font-semibold text-white hover:bg-acento-forte disabled:opacity-60"
        >
          <Plus className="size-4" aria-hidden="true" /> {criando ? "Abrindo…" : "Novo artigo"}
        </button>
        <button
          type="button"
          onClick={() => setPedindoRascunho((r) => !r)}
          aria-expanded={pedindoRascunho}
          className="flex h-9 items-center gap-1.5 rounded-full border border-fio-forte px-4 text-[13px] text-tinta hover:bg-barra"
        >
          <Sparkles className="size-4" aria-hidden="true" /> Rascunho com IA
        </button>
      </div>

      {pedindoRascunho && (
        <div className="max-w-3xl">
          <PedidoIA
            livro={p.livro}
            capitulos={p.capitulos}
            temGrifos={p.temGrifos}
            rotulo="rascunho com IA"
            acao="Escrever rascunho"
            ocupado={p.ocupado}
            focoPlaceholder="sobre o quê? (opcional)"
            aoPedir={async (fonte, foco) => {
              await p.pedir("artigo", fonte, foco);
              setPedindoRascunho(false);
            }}
          />
        </div>
      )}

      {p.artigos.length === 0 ? (
        <div className="flex h-[46vh] flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-fio-forte/50 text-center">
          <FileText className="size-8 text-tinta-3" aria-hidden="true" />
          <p className="t-mao mt-3 text-[24px]">nenhum artigo ainda</p>
          <p className="t-corpo mt-1 max-w-sm text-tinta-2">
            Escreva o que você entendeu do livro, com títulos, destaques e os seus grifos citados
            — ou peça um rascunho à IA e edite por cima.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {p.artigos.map((a) => (
            <li key={a.id}>
              <Link
                href={`/estudo/${p.livro.id}/artigos/${a.id}`}
                className={`cartao-artigo group flex h-full flex-col ${a.id === p.aberto ? "ring-2 ring-acento" : ""}`}
              >
                <p className="line-clamp-2 text-[16px] leading-snug font-extrabold text-tinta group-hover:text-acento-forte">
                  {a.titulo}
                </p>
                <p className="mt-2 line-clamp-4 flex-1 text-[13px] leading-relaxed text-tinta-2">
                  {a.trecho || <span className="italic">vazio por enquanto</span>}
                </p>
                <p className="t-meta mt-3 text-tinta-2">
                  {a.palavras} {a.palavras === 1 ? "palavra" : "palavras"} · editado {quando(a.atualizadoEm)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
