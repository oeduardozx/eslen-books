"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Estado = {
  rodando: boolean;
  etapa: "ocr" | "lendo" | "corrigindo" | "montando" | null;
  feitas: number;
  total: number;
  erro: string | null;
  ebookId: string | null;
};

const BOTAO =
  "mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-fio-forte text-[13px] font-semibold text-tinta transition-colors hover:border-acento hover:text-acento-forte disabled:pointer-events-none disabled:opacity-70";

/// Na ficha de um PDF: transformar em e-book — o texto refeito em
/// parágrafos, que o leitor diagrama na letra, no tamanho e no fundo que a
/// pessoa quiser. Pronto, o botão abre o e-book (que fica na estante, ao lado
/// do PDF). Enquanto faz, mostra o andamento; dá para sair e voltar.
export default function EbookDoPdf({ pdfId, ebookId }: { pdfId: string; ebookId: string | null }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado | null>(null);

  const consultar = useCallback(async () => {
    const r = await fetch(`/api/livros/${pdfId}/fluido`).catch(() => null);
    if (!r?.ok) return null;
    const novo = (await r.json()) as Estado;
    setEstado(novo);
    return novo;
  }, [pdfId]);

  // Pode já estar fazendo (pedido antes de sair da página).
  useEffect(() => {
    let vivo = true;
    fetch(`/api/livros/${pdfId}/fluido`)
      .then((r) => (r.ok ? (r.json() as Promise<Estado>) : null))
      .then((novo) => {
        if (vivo && novo) setEstado(novo);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pdfId]);

  const rodando = estado?.rodando ?? false;
  useEffect(() => {
    if (!rodando) return;
    const relogio = setInterval(async () => {
      const novo = await consultar();
      // Ficou pronto: a estante ganha o livro novo.
      if (novo && !novo.rodando) router.refresh();
    }, 1200);
    return () => clearInterval(relogio);
  }, [rodando, consultar, router]);

  async function fazer(corrigir = false) {
    setEstado((e) => ({
      rodando: true,
      etapa: "lendo",
      feitas: 0,
      total: 0,
      erro: null,
      ebookId: e?.ebookId ?? ebookId,
    }));
    const r = await fetch(`/api/livros/${pdfId}/fluido`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ corrigir }),
    }).catch(() => null);
    if (r?.ok) setEstado(await r.json());
    else setEstado((e) => (e ? { ...e, rodando: false, erro: "Não deu para começar. Tenta de novo?" } : e));
  }

  const pronto = estado?.ebookId ?? ebookId;

  if (rodando && estado) {
    const parte = estado.total ? Math.round((estado.feitas / estado.total) * 100) : 0;
    const rotulo =
      estado.etapa === "ocr"
        ? `Lendo as páginas escaneadas… ${estado.feitas} de ${estado.total || "?"}`
        : estado.etapa === "corrigindo"
          ? `Corrigindo o português… ${parte}%`
          : estado.etapa === "montando"
            ? "Montando o e-book…"
            : `Fazendo o e-book… ${parte}%`;
    return (
      <button type="button" disabled className={BOTAO} aria-live="polite">
        <BookOpenText className="size-4 animate-pulse" aria-hidden="true" />
        {rotulo}
      </button>
    );
  }

  if (pronto) {
    return (
      <>
        <Link href={`/ler/${pronto}`} className={BOTAO}>
          <BookOpenText className="size-4" aria-hidden="true" />
          Abrir o e-book
        </Link>
        <p className="t-meta mt-1.5 text-center text-tinta-2">
          {estado?.erro ? (
            <span className="text-perigo">{estado.erro} </span>
          ) : null}
          {/* Para PDF escaneado: a IA arruma o que o OCR leu errado. */}
          <button
            type="button"
            onClick={() => fazer(true)}
            className="underline-offset-2 hover:text-acento-forte hover:underline"
          >
            corrigir o português
          </button>
          {" · "}
          <button type="button" onClick={() => fazer()} className="underline-offset-2 hover:text-acento-forte hover:underline">
            refazer
          </button>
        </p>
      </>
    );
  }

  return (
    <>
      <button type="button" onClick={() => fazer()} className={BOTAO}>
        <BookOpenText className="size-4" aria-hidden="true" />
        {estado?.erro ? "Tentar de novo" : "Transformar em e-book"}
      </button>
      <p className={`t-meta mt-1.5 text-center ${estado?.erro ? "text-perigo" : "text-tinta-2"}`}>
        {estado?.erro ?? "letra, tamanho e fundo do seu jeito, como no Kindle"}
      </p>
    </>
  );
}
