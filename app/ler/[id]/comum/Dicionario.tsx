"use client";

import { ExternalLink, MessagesSquare, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Sentido = { classe: string; definicoes: string[] };
type Resposta =
  | { estado: "carregando" }
  | { estado: "ok"; palavra: string; sentidos: Sentido[]; fonte: string }
  | { estado: "vazio" }
  | { estado: "erro"; mensagem: string };

/// Definição rápida da palavra selecionada, sem sair do livro (a busca do
/// Kindle). Vem do Wikcionário; para o sentido no contexto da frase, o botão
/// passa a pergunta ao parceiro.
export default function Dicionario({
  palavra,
  lingua,
  ancora,
  aoFechar,
  aoPerguntar,
  aoAchar,
}: {
  palavra: string;
  lingua: string | null;
  ancora: DOMRect;
  aoFechar: () => void;
  aoPerguntar: () => void;
  /// O primeiro sentido achado — vai para o Vocabulário.
  aoAchar?: (definicao: string) => void;
}) {
  const aoAcharRef = useRef(aoAchar);
  useEffect(() => {
    aoAcharRef.current = aoAchar;
  }, [aoAchar]);
  const [resposta, setResposta] = useState<Resposta>({ estado: "carregando" });

  useEffect(() => {
    let vivo = true;
    fetch(
      `/api/dicionario?palavra=${encodeURIComponent(palavra)}&lingua=${lingua ?? "pt"}`,
    )
      .then(async (r) => {
        const json = await r.json();
        if (!vivo) return;
        if (r.status === 404) setResposta({ estado: "vazio" });
        else if (!r.ok) setResposta({ estado: "erro", mensagem: json.erro });
        else {
          setResposta({ estado: "ok", ...json });
          const primeiro = (json.sentidos as Sentido[] | undefined)?.[0]?.definicoes?.[0];
          if (primeiro) aoAcharRef.current?.(primeiro);
        }
      })
      .catch(() => {
        if (vivo) {
          setResposta({ estado: "erro", mensagem: "Sem conexão com o dicionário." });
        }
      });
    return () => {
      vivo = false;
    };
  }, [palavra, lingua]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  const largura = 320;
  const left = Math.min(
    Math.max(ancora.left + ancora.width / 2 - largura / 2, 8),
    window.innerWidth - largura - 8,
  );
  const cabeAbaixo = ancora.bottom + 280 < window.innerHeight;
  const posicao = cabeAbaixo
    ? { top: ancora.bottom + 10 }
    : { bottom: window.innerHeight - ancora.top + 10 };

  return (
    <div
      role="dialog"
      aria-label={`Dicionário: ${palavra}`}
      style={{ left, width: largura, ...posicao }}
      className="leitor-cartao fixed z-50 max-h-80 overflow-y-auto rounded-xl p-4 text-[13px]"
    >
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="flex-1 text-[17px] font-extrabold">{palavra}</h3>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar"
          className="leitor-icone size-7"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {resposta.estado === "carregando" && (
        <p className="text-(--l-tinta-2)">Procurando…</p>
      )}
      {resposta.estado === "vazio" && (
        <p className="text-(--l-tinta-2)">
          Não achei essa palavra no dicionário. Pergunte ao parceiro o que ela
          quer dizer aqui.
        </p>
      )}
      {resposta.estado === "erro" && (
        <p className="text-perigo">{resposta.mensagem}</p>
      )}
      {resposta.estado === "ok" &&
        resposta.sentidos.map((s) => (
          <div key={s.classe} className="mb-2.5">
            <p className="mb-1 text-[11px] font-semibold tracking-wide text-(--l-tinta-2) uppercase">
              {s.classe}
            </p>
            <ol className="list-decimal space-y-1 pl-4 leading-snug">
              {s.definicoes.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ol>
          </div>
        ))}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-(--l-fio) pt-2.5">
        <button
          type="button"
          onClick={aoPerguntar}
          className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] font-semibold text-(--l-realce-tinta) hover:bg-(--l-realce)"
        >
          <MessagesSquare className="size-3.5" aria-hidden="true" />
          Sentido nesta frase
        </button>
        {resposta.estado === "ok" && (
          <a
            href={resposta.fonte}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-[11px] text-(--l-tinta-2) hover:underline"
          >
            Wikcionário
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
