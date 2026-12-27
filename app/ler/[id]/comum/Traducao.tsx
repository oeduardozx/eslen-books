"use client";

import { Copy, Languages, X } from "lucide-react";
import { useEffect, useState } from "react";

type Estado = { estado: "carregando" } | { estado: "ok"; traducao: string } | { estado: "erro"; mensagem: string };

/// A tradução do trecho selecionado, num cartão junto dele — sem sair da
/// página, como o "Traduzir" do Kindle. Livro em português vira inglês; o
/// resto vira português.
export default function Traducao({
  texto,
  ancora,
  aoFechar,
}: {
  texto: string;
  ancora: DOMRect;
  aoFechar: () => void;
}) {
  const [estado, setEstado] = useState<Estado>({ estado: "carregando" });

  useEffect(() => {
    let vivo = true;
    fetch("/api/traduzir-trecho", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto }),
    })
      .then(async (r) => {
        const json = await r.json();
        if (!vivo) return;
        if (r.ok) setEstado({ estado: "ok", traducao: json.traducao });
        else setEstado({ estado: "erro", mensagem: json.erro ?? "Não deu para traduzir." });
      })
      .catch(() => {
        if (vivo) setEstado({ estado: "erro", mensagem: "Sem conexão." });
      });
    return () => {
      vivo = false;
    };
  }, [texto]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  const largura = Math.min(360, window.innerWidth - 16);
  const left = Math.min(
    Math.max(ancora.left + ancora.width / 2 - largura / 2, 8),
    window.innerWidth - largura - 8,
  );
  const cabeAbaixo = ancora.bottom + 260 < window.innerHeight;
  const posicao = cabeAbaixo
    ? { top: ancora.bottom + 10 }
    : { bottom: window.innerHeight - ancora.top + 10 };

  return (
    <div
      role="dialog"
      aria-label="Tradução"
      style={{ left, width: largura, ...posicao }}
      className="leitor-cartao fixed z-50 max-h-80 overflow-y-auto rounded-xl p-4 text-[13.5px]"
    >
      <div className="mb-2 flex items-center gap-2 text-[12px] text-(--l-tinta-2)">
        <Languages className="size-4" aria-hidden="true" />
        <span className="flex-1">Tradução</span>
        {estado.estado === "ok" && (
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(estado.traducao).catch(() => {})}
            aria-label="Copiar a tradução"
            title="Copiar"
            className="leitor-icone size-7"
          >
            <Copy className="size-3.5" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="leitor-icone size-7">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      {estado.estado === "carregando" && (
        <p className="animate-pulse text-(--l-tinta-2)" role="status">
          Traduzindo…
        </p>
      )}
      {estado.estado === "ok" && <p className="leading-relaxed whitespace-pre-line">{estado.traducao}</p>}
      {estado.estado === "erro" && <p className="text-perigo">{estado.mensagem}</p>}
    </div>
  );
}
