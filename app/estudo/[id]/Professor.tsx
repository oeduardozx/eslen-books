"use client";

import { ArrowUp, Loader2, Mic, RotateCcw, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useDitado } from "@/app/componentes/useDitado";
import type { Livro } from "./Estudo";

type Mensagem = { id: string; papel: "voce" | "professor" | "sistema"; texto: string };
type Estado = {
  mensagens: Mensagem[];
  partes: string[];
  parte: number;
  guia: string | null;
  preparando: boolean;
};

const ATALHOS = [
  { rotulo: "Me ensina o próximo ponto", texto: "Me ensina o próximo ponto." },
  { rotulo: "Quero explicar com minhas palavras", texto: "Quero explicar com minhas palavras o que vimos. Me diz o que explicar." },
  { rotulo: "Me faz uma pergunta", texto: "Me faz uma pergunta sobre isso." },
];

/// A conversa com o professor do livro (lib/professor.ts): o centro da área
/// de estudo. Ele ensina um passo por vez e pede que a pessoa explique com as
/// próprias palavras — escrevendo ou falando, pelo microfone.
export default function Professor({ livro }: { livro: Livro }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [falando, setFalando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [verGuia, setVerGuia] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const fimRef = useRef<HTMLDivElement>(null);
  const caixaRef = useRef<HTMLTextAreaElement>(null);
  const abriu = useRef(false);

  const ditado = useDitado(
    useCallback((dito: string) => setTexto((t) => (t.trim() ? `${t.trimEnd()} ${dito}` : dito)), []),
  );

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/livros/${livro.id}/professor`).catch(() => null);
    if (r?.ok) setEstado((await r.json()) as Estado);
  }, [livro.id]);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/livros/${livro.id}/professor`)
      .then((r) => r.json() as Promise<Estado>)
      .then((e) => {
        if (vivo) setEstado(e);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [livro.id]);

  const conversar = useCallback(
    async (corpo: { tipo: "comecar" } | { tipo: "mensagem"; texto: string }) => {
      setErro(null);
      setFalando("");
      if (corpo.tipo === "mensagem") {
        // A fala dela aparece na hora; o banco confirma no fim.
        setEstado((e) =>
          e ? { ...e, mensagens: [...e.mensagens, { id: `agora-${Date.now()}`, papel: "voce", texto: corpo.texto }] } : e,
        );
      }
      let resposta = "";
      let falhou: string | null = null;
      try {
        const r = await fetch(`/api/livros/${livro.id}/professor`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corpo),
        });
        if (!r.ok || !r.body) throw new Error();
        const leitor = r.body.getReader();
        const decodificador = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          buffer += decodificador.decode(value, { stream: true });
          const eventos = buffer.split("\n\n");
          buffer = eventos.pop() ?? "";
          for (const evento of eventos) {
            try {
              const dado = JSON.parse(evento.replace(/^data: /, "")) as { t?: string; erro?: string };
              if (dado.t) {
                resposta += dado.t;
                setFalando(resposta.replace(/\[\[\[[\s\S]*?(\]\]\]|$)/g, "").trimStart());
              }
              if (dado.erro) falhou = dado.erro;
            } catch {
              // evento incompleto: chega no próximo pedaço
            }
          }
        }
      } catch {
        falhou = "Não consegui falar com o professor. Tente de novo.";
      }
      if (falhou) {
        setErro(falhou);
        // O que ela escreveu volta para a caixa, para não se perder.
        if (corpo.tipo === "mensagem") setTexto((t) => t || corpo.texto);
      }
      setFalando(null);
      await carregar();
    },
    [livro.id, carregar],
  );

  // Conversa nova: o professor abre, sem esperar ela escrever.
  useEffect(() => {
    if (!estado || abriu.current || estado.mensagens.length > 0) return;
    abriu.current = true;
    void conversar({ tipo: "comecar" });
  }, [estado, conversar]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [estado?.mensagens.length, falando]);

  if (!estado) return <p className="t-meta py-10 text-center text-tinta-2">abrindo…</p>;

  const ocupado = falando !== null;
  const enviar = (t: string) => {
    if (!t.trim() || ocupado) return;
    setTexto("");
    void conversar({ tipo: "mensagem", texto: t.trim() });
  };

  return (
    <section aria-label="Conversa com o professor" className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        {estado.partes.length > 1 ? (
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-tinta-2">
            <span className="shrink-0">Estudando</span>
            <select
              value={estado.parte}
              disabled={ocupado}
              onChange={async (e) => {
                const parte = Number(e.target.value);
                setEstado((s) => (s ? { ...s, parte } : s));
                await fetch(`/api/livros/${livro.id}/professor`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ parte }),
                }).catch(() => {});
                await carregar();
                void conversar({ tipo: "comecar" });
              }}
              className="min-w-0 flex-1 truncate rounded-lg border border-fio-forte/60 bg-papel-cartao px-2.5 py-1.5 text-[13px] font-semibold text-tinta outline-none focus:border-acento sm:flex-none sm:max-w-md"
            >
              {estado.partes.map((p, i) => (
                <option key={i} value={i}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="flex-1" />
        )}
        {estado.guia && (
          <button
            type="button"
            onClick={() => setVerGuia((v) => !v)}
            aria-expanded={verGuia}
            className="t-meta text-tinta-2 hover:text-tinta"
          >
            como vou te ensinar
          </button>
        )}
        {estado.mensagens.length > 0 &&
          (confirmar ? (
            <span className="t-meta text-tinta-2">
              apaga a conversa ·{" "}
              <button
                type="button"
                className="font-semibold text-perigo hover:underline"
                onClick={async () => {
                  setConfirmar(false);
                  await fetch(`/api/livros/${livro.id}/professor`, { method: "DELETE" }).catch(() => {});
                  abriu.current = false;
                  await carregar();
                }}
              >
                recomeçar
              </button>{" "}
              ·{" "}
              <button type="button" className="hover:underline" onClick={() => setConfirmar(false)}>
                deixa
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmar(true)}
              aria-label="Recomeçar a conversa"
              title="Recomeçar a conversa"
              className="text-tinta-2 hover:text-tinta"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>
          ))}
      </div>

      {verGuia && estado.guia && (
        <div className="post-it mb-6 text-[13.5px] leading-relaxed whitespace-pre-line text-tinta">{estado.guia}</div>
      )}

      <div className="space-y-5">
        {estado.mensagens.map((m) =>
          m.papel === "sistema" ? (
            <p key={m.id} className="t-meta text-center text-tinta-2">
              — {m.texto} —
            </p>
          ) : m.papel === "voce" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-acento-fundo px-4 py-2.5 text-[14.5px] whitespace-pre-line text-tinta">
                {m.texto}
              </p>
            </div>
          ) : (
            <div key={m.id} className="texto-estudo">
              <ReactMarkdown>{m.texto}</ReactMarkdown>
            </div>
          ),
        )}
        {falando !== null && (
          <div className="texto-estudo" aria-live="polite">
            {falando ? (
              <ReactMarkdown>{falando}</ReactMarkdown>
            ) : (
              <p className="t-meta flex items-center gap-2 text-tinta-2">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {estado.preparando || (!estado.guia && estado.mensagens.length === 0)
                  ? "lendo o livro para saber como ensinar…"
                  : "pensando…"}
              </p>
            )}
          </div>
        )}
        {erro && (
          <p role="alert" className="text-[13.5px] text-perigo">
            {erro}
          </p>
        )}
        <div ref={fimRef} className="scroll-mb-44" />
      </div>

      <div className="sticky bottom-0 mt-6 bg-papel pt-2 pb-[max(12px,env(safe-area-inset-bottom))] before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-linear-to-t before:from-papel before:to-transparent before:content-['']">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {ATALHOS.map((a) => (
            <button
              key={a.rotulo}
              type="button"
              disabled={ocupado}
              onClick={() => enviar(a.texto)}
              className="h-8 shrink-0 rounded-full border border-fio-forte/70 bg-papel-cartao px-3 text-[12.5px] whitespace-nowrap text-tinta hover:border-acento disabled:opacity-50"
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviar(texto);
          }}
          className="rounded-2xl border border-fio-forte/60 bg-papel-cartao p-2 shadow-[0_8px_24px_-16px_rgb(31_36_48/0.35)]"
        >
          {(ditado.provisorio || ditado.estado !== "parado" || ditado.erro) && (
            <p className="t-meta px-2 pt-1 text-tinta-2" role="status">
              {ditado.erro ? (
                <span className="text-perigo">{ditado.erro}</span>
              ) : ditado.estado === "transcrevendo" ? (
                "transcrevendo…"
              ) : ditado.provisorio ? (
                <span className="italic">{ditado.provisorio}</span>
              ) : (
                `ouvindo${ditado.segundos ? ` · ${Math.floor(ditado.segundos / 60)}:${String(ditado.segundos % 60).padStart(2, "0")}` : "…"} — toque no quadrado para parar`
              )}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={caixaRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={Math.min(8, Math.max(1, texto.split("\n").length, Math.ceil(texto.length / 70)))}
              placeholder="Explique com suas palavras, ou pergunte"
              aria-label="Escrever para o professor"
              className="max-h-56 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14.5px] text-tinta outline-none placeholder:text-tinta-3"
            />
            <button
              type="button"
              onClick={ditado.alternar}
              disabled={ditado.estado === "transcrevendo"}
              aria-label={ditado.estado === "ouvindo" ? "Parar o ditado" : "Falar em vez de escrever"}
              title={ditado.estado === "ouvindo" ? "Parar o ditado" : "Falar em vez de escrever"}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                ditado.estado === "ouvindo"
                  ? "animate-pulse bg-perigo text-white"
                  : "text-tinta-2 hover:bg-barra hover:text-tinta disabled:opacity-40"
              }`}
            >
              {ditado.estado === "ouvindo" ? (
                <Square className="size-3.5" fill="currentColor" aria-hidden="true" />
              ) : ditado.estado === "transcrevendo" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Mic className="size-[18px]" aria-hidden="true" />
              )}
            </button>
            <button
              type="submit"
              disabled={ocupado || !texto.trim()}
              aria-label="Enviar"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-acento text-white disabled:opacity-40"
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
