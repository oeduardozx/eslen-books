"use client";

import { BookOpenText, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Estado = {
  rodando: boolean;
  etapa: "ocr" | "lendo" | "corrigindo" | "montando" | null;
  feitas: number;
  total: number;
  erro: string | null;
  ebookId: string | null;
};

type Aviso = { texto: string; erro?: boolean } | null;

/// "Ler como e-book", de dentro do PDF: se o e-book já existe, abre; se não,
/// faz (lib/fluido.ts) e abre sozinho quando fica pronto. Enquanto faz, uma
/// pílula no alto conta o andamento — dá para seguir lendo o PDF.
export function useEbook(pdfId: string) {
  const router = useRouter();
  const [aviso, setAviso] = useState<Aviso>(null);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (relogio.current) clearInterval(relogio.current);
  }, []);

  const consultar = async () => {
    const r = await fetch(`/api/livros/${pdfId}/fluido`).catch(() => null);
    return r?.ok ? ((await r.json()) as Estado) : null;
  };

  function acompanhar(estado: Estado) {
    if (estado.erro) {
      setAviso({ texto: estado.erro, erro: true });
      return true;
    }
    if (!estado.rodando && estado.ebookId) {
      setAviso(null);
      router.push(`/ler/${estado.ebookId}`);
      return true;
    }
    const parte = estado.total ? Math.round((estado.feitas / estado.total) * 100) : 0;
    setAviso({
      texto:
        estado.etapa === "ocr"
          ? `Lendo as páginas escaneadas · ${estado.feitas} de ${estado.total || "…"}`
          : estado.etapa === "corrigindo"
            ? `Corrigindo o português · ${parte}%`
            : estado.etapa === "montando"
            ? "Montando o e-book…"
            : `Fazendo o e-book · ${parte}%`,
    });
    return false;
  }

  async function abrir() {
    if (relogio.current) return;
    let estado = await consultar();
    if (estado?.ebookId && !estado.rodando) {
      router.push(`/ler/${estado.ebookId}`);
      return;
    }
    if (!estado?.rodando) {
      const r = await fetch(`/api/livros/${pdfId}/fluido`, { method: "POST" }).catch(() => null);
      estado = r?.ok ? ((await r.json()) as Estado) : null;
    }
    if (!estado) {
      setAviso({ texto: "Não deu para começar o e-book. Tenta de novo?", erro: true });
      return;
    }
    if (acompanhar(estado)) return;
    relogio.current = setInterval(async () => {
      const novo = await consultar();
      if (novo && acompanhar(novo) && relogio.current) {
        clearInterval(relogio.current);
        relogio.current = null;
      }
    }, 1200);
  }

  return { abrir, aviso, fechar: () => setAviso(null) };
}

/// A pílula do andamento, no mesmo lugar e jeito da do OCR.
export function AvisoEbook({ aviso, aoFechar }: { aviso: Aviso; aoFechar: () => void }) {
  if (!aviso) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center">
      <p
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-(--l-pilula) py-1 pr-1 pl-3.5 text-[12px] text-white shadow-lg"
        role="status"
        aria-live="polite"
      >
        <BookOpenText className={`size-3.5 ${aviso.erro ? "" : "animate-pulse"}`} aria-hidden="true" />
        {aviso.texto}
        {!aviso.erro && <span className="text-white/65">— abre sozinho quando ficar pronto</span>}
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar aviso"
          className="ml-1 rounded-full p-1 hover:bg-white/15"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </p>
    </div>
  );
}
