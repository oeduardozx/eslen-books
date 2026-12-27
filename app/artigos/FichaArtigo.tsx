"use client";

import { PenLine, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import NotaDe10 from "@/app/componentes/NotaDe10";
import { Button } from "@/components/ui/button";
import { IDIOMAS, minutosDeLeitura, type ArtigoMesa, type CategoriaArtigo } from "./tipos";

/// O artigo em foco, na coluna da direita — a mesma ficha dos livros: onde
/// você parou num post-it, o botão de ler e as ações num canto só.
export default function FichaArtigo({
  artigo,
  categorias,
  palavrasGerando,
  alterar,
  aoRefazer,
  aoApagar,
  aoCriarCategoria,
}: {
  artigo: ArtigoMesa;
  categorias: CategoriaArtigo[];
  palavrasGerando: number | undefined;
  alterar: (mudanca: Partial<Pick<ArtigoMesa, "favorito" | "nota" | "lido" | "categoriaId">>) => void;
  aoRefazer: () => void;
  aoApagar: () => void;
  aoCriarCategoria: (nome: string) => Promise<string | null>;
}) {
  const [confirmando, setConfirmando] = useState<"apagar" | "refazer" | null>(null);
  const [novaCategoria, setNovaCategoria] = useState<string | null>(null);

  const gerando = artigo.estado === "gerando";
  const erro = artigo.estado === "erro";
  const porcentagem = Math.round(artigo.progresso * 100);
  const lendo = !artigo.lido && artigo.progresso > 0.02;
  const minutos = minutosDeLeitura(artigo.palavras);

  // A letra à mão fala; a linha de forma embaixo repete o número exato.
  const anotacao = gerando
    ? "a IA tá escrevendo…"
    : erro
      ? "não deu certo ✗"
      : artigo.lido
        ? "li esse! ✓"
        : lendo
          ? "parei no meio →"
          : "ainda não li";
  const detalhe = gerando
    ? palavrasGerando
      ? `${palavrasGerando.toLocaleString("pt-BR")} palavras até agora`
      : "começando…"
    : erro
      ? (artigo.erro ?? "")
      : lendo
        ? `${porcentagem}% lido · faltam uns ${Math.max(1, Math.round(minutos * (1 - artigo.progresso)))} min`
        : artigo.palavras
          ? `${minutos} min de leitura · ${artigo.palavras.toLocaleString("pt-BR")} palavras`
          : "vazio por enquanto";

  const acao = artigo.lido ? "Ler de novo" : lendo ? "Continuar lendo" : "Ler artigo";

  const detalhes: [string, React.ReactNode][] = [
    [
      "Origem",
      artigo.origem === "youtube"
        ? `YouTube${artigo.autor ? ` · ${artigo.autor}` : ""}`
        : artigo.origem === "texto"
          ? "Texto colado"
          : "Escrito por você",
    ],
    ...(artigo.idiomaOriginal
      ? [
          [
            "Tradução",
            `do ${IDIOMAS[artigo.idiomaOriginal] ?? artigo.idiomaOriginal}`,
          ] as [string, string],
        ]
      : []),
    ["Chegou", artigo.quando],
  ];

  return (
    <div className="entrada px-6 pt-1 pb-6">
      <p className="t-mao h-10 text-[20px] leading-10 text-margem-tinta">
        artigo nº {String(artigo.numero).padStart(3, "0")}
      </p>

      {/* O recorte preso com fita: o grifo do texto, ou o começo dele. */}
      <div className="relative mx-auto mt-8 w-full rotate-[-1.2deg]">
        <span aria-hidden="true" className="fita" />
        <div className="rounded-md border border-fio bg-papel-cartao px-4 pt-5 pb-4 shadow-[0_10px_20px_-12px_rgba(31,36,48,0.35)]">
          {artigo.grifo ? (
            <p className="text-[13.5px] leading-[1.7] text-tinta">
              <mark className="grifo-recorte">{artigo.grifo}</mark>
            </p>
          ) : (
            <p className="line-clamp-4 text-[13px] leading-relaxed text-tinta-2">
              {artigo.trecho || (gerando ? "…" : "folha em branco")}
            </p>
          )}
        </div>
      </div>

      <h2 className="mt-6 text-[19px] leading-tight font-extrabold tracking-[-0.01em] text-tinta">
        {artigo.titulo}
      </h2>
      {artigo.resumo && <p className="t-corpo mt-1.5 text-tinta-2">{artigo.resumo}</p>}

      <div className="post-it mt-5">
        <p
          className={`t-mao text-[22px] leading-none ${
            artigo.lido ? "text-verde" : erro ? "text-perigo" : "text-acento"
          }`}
        >
          {anotacao}
        </p>
        <p className="t-meta mt-2 line-clamp-3 text-tinta-2">{detalhe}</p>
      </div>

      {erro ? (
        <Button
          type="button"
          onClick={aoRefazer}
          className="mt-5 h-10 w-full rounded-full text-[13px] font-semibold"
        >
          Tentar de novo
        </Button>
      ) : (
        <Button
          className="mt-5 h-10 w-full rounded-full text-[13px] font-semibold"
          nativeButton={false}
          render={<Link href={`/artigos/${artigo.id}`} />}
        >
          {gerando ? "Ver sendo escrito" : acao}
        </Button>
      )}

      <NotaDe10
        valor={artigo.nota}
        desabilitado={gerando}
        aoMudar={(nota) => alterar({ nota })}
      />

      <dl className="t-meta onda-cima mt-6 space-y-1.5 pt-5">
        <div className="flex items-center gap-3">
          <dt className="w-20 shrink-0 text-tinta-2">Categoria</dt>
          <dd className="min-w-0 flex-1">
            {novaCategoria !== null ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const nome = novaCategoria.trim();
                  if (!nome) return setNovaCategoria(null);
                  const id = await aoCriarCategoria(nome);
                  if (id) alterar({ categoriaId: id });
                  setNovaCategoria(null);
                }}
              >
                <input
                  autoFocus
                  value={novaCategoria}
                  onChange={(e) => setNovaCategoria(e.target.value)}
                  onBlur={() => !novaCategoria.trim() && setNovaCategoria(null)}
                  onKeyDown={(e) => e.key === "Escape" && setNovaCategoria(null)}
                  placeholder="nome e Enter"
                  maxLength={40}
                  aria-label="Nome da nova categoria"
                  className="h-7 w-full rounded-md border border-acento bg-papel-cartao px-2 text-[12px] text-tinta outline-none"
                />
              </form>
            ) : (
              <select
                value={artigo.categoriaId ?? ""}
                disabled={gerando}
                onChange={(e) => {
                  if (e.target.value === "+") setNovaCategoria("");
                  else alterar({ categoriaId: e.target.value || null });
                }}
                aria-label="Categoria do artigo"
                className="h-7 w-full rounded-md border border-fio-forte/60 bg-transparent px-1.5 text-[12px] text-tinta outline-none hover:bg-barra focus-visible:border-acento"
              >
                <option value="">sem categoria</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
                <option value="+">+ nova categoria…</option>
              </select>
            )}
          </dd>
        </div>
        {detalhes.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex gap-3">
            <dt className="w-20 shrink-0 text-tinta-2">{rotulo}</dt>
            <dd className="min-w-0 truncate text-tinta">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="onda-cima mt-4 flex flex-wrap items-center gap-1 pt-5">
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-pressed={artigo.favorito}
          aria-label={artigo.favorito ? "Remover dos favoritos" : "Marcar como favorito"}
          onClick={() => alterar({ favorito: !artigo.favorito })}
          className={artigo.favorito ? "text-grifo-forte" : "text-tinta-2"}
        >
          <Star fill={artigo.favorito ? "currentColor" : "none"} />
        </Button>
        {!gerando && (
          <>
            <Button
              variant="ghost"
              type="button"
              onClick={() => alterar({ lido: !artigo.lido })}
              className="px-2.5"
            >
              {artigo.lido ? "Não lido" : "Já li"}
            </Button>
            <Button
              variant="ghost"
              type="button"
              nativeButton={false}
              render={<Link href={`/artigos/${artigo.id}?editar=1`} />}
              className="px-2.5"
            >
              <PenLine className="size-3.5" /> Editar
            </Button>
          </>
        )}
        {artigo.origem !== "escrito" && !gerando && !erro && (
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              if (confirmando === "refazer") {
                setConfirmando(null);
                aoRefazer();
              } else setConfirmando("refazer");
            }}
            title="A IA escreve de novo a partir do original — o que você editou se perde"
            className={`px-2.5 ${confirmando === "refazer" ? "bg-acento-fundo font-semibold text-acento-forte" : ""}`}
          >
            {confirmando === "refazer" ? "Refazer mesmo?" : "Refazer"}
          </Button>
        )}
        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            if (confirmando === "apagar") aoApagar();
            else setConfirmando("apagar");
          }}
          onBlur={() => setConfirmando(null)}
          className={`px-2.5 hover:bg-perigo-fundo hover:text-perigo ${
            confirmando === "apagar" ? "bg-perigo-fundo font-semibold text-perigo" : ""
          }`}
        >
          {confirmando === "apagar" ? "Apagar mesmo?" : "Apagar"}
        </Button>
      </div>
    </div>
  );
}
