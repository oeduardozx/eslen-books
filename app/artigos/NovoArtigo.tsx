"use client";

import { ClipboardPaste, PenLine, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import type { CategoriaArtigo } from "./tipos";

type Aba = "youtube" | "texto" | "escrever";
type Previa = { id: string; titulo: string; canal: string } | null;

const ABAS: [Aba, string][] = [
  ["youtube", "Vídeo do YouTube"],
  ["texto", "Colar texto"],
  ["escrever", "Escrever do zero"],
];

/// Aceita o que dá para reconhecer como vídeo sem ir ao servidor.
const pareceVideo = (s: string) =>
  /(?:youtube\.com\/(?:watch|shorts|live|embed)|youtu\.be\/)/i.test(s.trim());

/// Ícone do YouTube: triângulo branco na pílula vermelha.
function IconeYoutube({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 20" aria-hidden="true" className={className}>
      <rect width="28" height="20" rx="5" fill="#e62117" />
      <path d="M11.2 5.6v8.8l7.6-4.4z" fill="#fff" />
    </svg>
  );
}

/// O "+" da aba Artigos. Abre a janela com as três formas de começar: link
/// de vídeo, texto colado ou folha em branco. Colar um link do YouTube ou um
/// texto grande em qualquer lugar da página abre a janela já preenchida.
export default function NovoArtigo({
  categorias,
  grande = false,
}: {
  categorias: CategoriaArtigo[];
  /// Na estante vazia: as três opções como cartões no meio da página.
  grande?: boolean;
}) {
  const [aberta, setAberta] = useState<{ aba: Aba; valor?: string } | null>(null);

  // Colar fora de um campo: link de vídeo ou texto grande viram artigo novo.
  useEffect(() => {
    if (grande) return;
    const colar = (e: ClipboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest("input, textarea, [contenteditable='true']")) return;
      const texto = e.clipboardData?.getData("text/plain") ?? "";
      if (pareceVideo(texto) && texto.trim().length < 300) {
        e.preventDefault();
        setAberta({ aba: "youtube", valor: texto.trim() });
      } else if (texto.trim().length > 200) {
        e.preventDefault();
        setAberta({ aba: "texto", valor: texto });
      }
    };
    window.addEventListener("paste", colar);
    return () => window.removeEventListener("paste", colar);
  }, [grande]);

  return (
    <>
      {grande ? (
        <div className="mx-auto mt-10 grid max-w-2xl gap-4 sm:grid-cols-3">
          {(
            [
              ["youtube", "Vídeo do YouTube", "cola o link e ele vira texto", null],
              ["texto", "Colar texto", "qualquer texto, formatado bonito", ClipboardPaste],
              ["escrever", "Escrever", "uma folha em branco", PenLine],
            ] as const
          ).map(([aba, titulo, dica, Icone]) => (
            <button
              key={aba}
              type="button"
              onClick={() => setAberta({ aba })}
              className="cartao-artigo flex flex-col items-center gap-3 text-center"
            >
              {Icone ? (
                <Icone className="size-7 text-acento" aria-hidden="true" />
              ) : (
                <IconeYoutube className="h-7 w-10" />
              )}
              <span className="text-[14px] font-bold text-tinta">{titulo}</span>
              <span className="t-meta text-tinta-2">{dica}</span>
            </button>
          ))}
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          type="button"
          onClick={() => setAberta({ aba: "youtube" })}
          aria-label="Novo artigo"
          title="Novo artigo (ou cole um link do YouTube na página)"
        >
          <Plus />
        </Button>
      )}

      {aberta && (
        <Janela
          key={`${aberta.aba}-${aberta.valor ?? ""}`}
          abaInicial={aberta.aba}
          valorInicial={aberta.valor ?? ""}
          categorias={categorias}
          aoFechar={() => setAberta(null)}
        />
      )}
    </>
  );
}

function Janela({
  abaInicial,
  valorInicial,
  categorias,
  aoFechar,
}: {
  abaInicial: Aba;
  valorInicial: string;
  categorias: CategoriaArtigo[];
  aoFechar: () => void;
}) {
  const router = useRouter();
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [link, setLink] = useState(abaInicial === "youtube" ? valorInicial : "");
  const [texto, setTexto] = useState(abaInicial === "texto" ? valorInicial : "");
  const [categoria, setCategoria] = useState<string>("ia");
  const [previa, setPrevia] = useState<{ link: string; dados: Previa } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !enviando) aoFechar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar, enviando]);

  useEffect(() => {
    if (aba === "youtube") campo.current?.focus();
    if (aba === "texto") area.current?.focus();
  }, [aba]);

  // A prévia do vídeo: título e canal, para ter certeza do que colou.
  // Guardada junto com o link de onde veio: link trocado, prévia velha some.
  useEffect(() => {
    const alvo = link.trim();
    if (aba !== "youtube" || !pareceVideo(alvo)) return;
    let cancelado = false;
    const t = window.setTimeout(async () => {
      const r = await fetch(`/api/avulsos/video?url=${encodeURIComponent(alvo)}`).catch(
        () => null,
      );
      const dados = r?.ok ? await r.json() : null;
      if (!cancelado) setPrevia({ link: alvo, dados: dados?.id ? dados : null });
    }, 250);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
  }, [aba, link]);
  const previaAtual = previa?.link === link.trim() ? previa.dados : null;
  const procurando = pareceVideo(link) && previa?.link !== link.trim();

  const palavras = texto.trim() ? texto.trim().split(/\s+/).length : 0;
  const pronto =
    aba === "escrever" ||
    (aba === "texto" && texto.trim().length >= 40) ||
    (aba === "youtube" && pareceVideo(link));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!pronto || enviando) return;
    setErro(null);
    setEnviando(true);
    const corpo =
      aba === "youtube"
        ? { tipo: "youtube", url: link.trim(), categoria }
        : aba === "texto"
          ? { tipo: "texto", texto, categoria }
          : { tipo: "escrever", categoria: categoria === "ia" ? null : categoria };
    const r = await fetch("/api/avulsos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    }).catch(() => null);
    const dados = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !dados?.id) {
      setErro(dados?.erro ?? "Não deu certo. Tenta de novo?");
      setEnviando(false);
      return;
    }
    if (aba === "escrever") {
      router.push(`/artigos/${dados.id}?editar=1`);
      return;
    }
    // A mesa escuta e põe o artigo novo em foco.
    window.dispatchEvent(new CustomEvent("eslen:artigo-novo", { detail: dados.id }));
    router.refresh();
    aoFechar();
  }

  const rotuloEnviar =
    aba === "escrever"
      ? "Abrir folha em branco"
      : enviando
        ? aba === "youtube"
          ? "pegando a legenda…"
          : "mandando…"
        : "Transformar em artigo";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novo artigo"
      onClick={(e) => {
        if (e.target === e.currentTarget && !enviando) aoFechar();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-tinta/35 p-6"
    >
      <form
        onSubmit={enviar}
        className="ficha surgir relative my-auto w-[min(40rem,100%)] rounded-xl border border-fio px-8 pt-1 pb-7 shadow-[0_18px_44px_-14px_rgba(35,32,26,.35)]"
      >
        <p className="t-mao h-10 text-[22px] leading-10 text-margem-tinta">novo artigo</p>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar"
          className="absolute top-2 right-3 flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        <div role="tablist" className="mt-6 flex gap-6">
          {ABAS.map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={aba === valor}
              onClick={() => {
                setAba(valor);
                setErro(null);
                if (valor === "escrever" && categoria === "ia") setCategoria("");
              }}
              className={`text-[13px] ${
                aba === valor ? "marca-texto font-semibold text-tinta" : "text-tinta-2 hover:text-tinta"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>

        <div className="mt-5 min-h-[15rem]">
          {aba === "youtube" && (
            <>
              <label className="flex h-11 items-center gap-3 rounded-lg border border-fio-forte bg-papel-cartao px-3 focus-within:border-acento focus-within:ring-3 focus-within:ring-acento/30">
                <IconeYoutube className="h-4 w-6 shrink-0" />
                <input
                  ref={campo}
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="cole o link do vídeo aqui"
                  aria-label="Link do vídeo do YouTube"
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-tinta outline-none placeholder:text-tinta-2"
                />
              </label>

              {previaAtual ? (
                <div className="surgir mt-4 flex gap-4 rounded-lg border border-fio bg-papel-cartao p-3">
                  {/* Miniatura do próprio YouTube. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://i.ytimg.com/vi/${previaAtual.id}/hqdefault.jpg`}
                    alt=""
                    className="aspect-video w-44 shrink-0 rounded-md object-cover"
                  />
                  <div className="min-w-0 self-center">
                    <p className="line-clamp-2 text-[14px] leading-snug font-bold text-tinta">
                      {previaAtual.titulo || "Vídeo do YouTube"}
                    </p>
                    {previaAtual.canal && <p className="t-meta mt-1 text-tinta-2">{previaAtual.canal}</p>}
                  </div>
                </div>
              ) : (
                <p className="t-corpo mt-4 text-tinta-2">
                  {procurando && pareceVideo(link)
                    ? "procurando o vídeo…"
                    : "A IA lê a legenda do vídeo e escreve um artigo que se lê sozinho, sem a conversa fiada. Vídeo em inglês vira artigo em português."}
                </p>
              )}
            </>
          )}

          {aba === "texto" && (
            <>
              <textarea
                ref={area}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="cole o texto aqui — de um site, de um PDF, das suas notas…"
                aria-label="Texto para virar artigo"
                className="h-60 w-full resize-none rounded-lg border border-fio-forte bg-papel-cartao p-3 text-[13.5px] leading-relaxed text-tinta outline-none placeholder:text-tinta-2 focus:border-acento focus:ring-3 focus:ring-acento/30"
              />
              <p className="t-meta mt-1.5 text-tinta-2">
                {palavras > 0
                  ? `${palavras.toLocaleString("pt-BR")} palavras · a IA organiza em seções, formata e traduz se não estiver em português`
                  : "A IA organiza em seções, formata e traduz se não estiver em português — sem mudar o conteúdo."}
              </p>
            </>
          )}

          {aba === "escrever" && (
            <div className="flex h-60 flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed border-fio-forte/60 text-center">
              <PenLine className="size-7 text-tinta-3" aria-hidden="true" />
              <p className="t-mao mt-3 text-[22px]">uma folha em branco</p>
              <p className="t-corpo mt-1 max-w-xs text-tinta-2">
                Com títulos, listas, destaques e marca-texto. Digite / para ver os comandos.
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[12.5px] text-tinta-2">
            Categoria
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="h-8 rounded-md border border-fio-forte bg-papel-cartao px-2 text-[12.5px] text-tinta outline-none focus-visible:border-acento"
            >
              {aba !== "escrever" && <option value="ia">a IA escolhe</option>}
              <option value="">sem categoria</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <span className="flex-1" />
          {erro && (
            <p role="alert" className="t-meta w-full text-perigo sm:order-first sm:w-auto sm:flex-1">
              {erro}
            </p>
          )}
          <Button
            type="submit"
            disabled={!pronto || enviando}
            className="h-10 rounded-full px-5 text-[13px] font-semibold"
          >
            {rotuloEnviar}
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
