"use client";

import { MapPin, Search, Sparkles, Tag, User } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Item = {
  nome: string;
  tipo: "pessoa" | "lugar" | "termo";
  descricao: string;
  apelidos: string[];
};
type Estado = {
  estado: "nenhum" | "gerando" | "pronto" | "erro";
  erro: string | null;
  itens: Item[];
};

const TIPOS = [
  { valor: "todos", rotulo: "Tudo" },
  { valor: "pessoa", rotulo: "Pessoas" },
  { valor: "lugar", rotulo: "Lugares" },
  { valor: "termo", rotulo: "Termos" },
] as const;

const ICONE = { pessoa: User, lugar: MapPin, termo: Tag };

/// A aba "X-Ray" da gaveta, como a do Kindle: quem é quem, onde, e o que
/// significa cada termo. A IA lê o livro uma vez e a lista fica guardada;
/// "ver no livro" abre a busca com as passagens em que o item aparece.
export default function Xray({
  livroId,
  aoBuscar,
}: {
  livroId: string;
  aoBuscar: (termo: string) => void;
}) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [filtro, setFiltro] = useState<(typeof TIPOS)[number]["valor"]>("todos");
  const [aberto, setAberto] = useState<string | null>(null);

  const consultar = useCallback(async () => {
    const r = await fetch(`/api/livros/${livroId}/xray`).catch(() => null);
    if (!r?.ok) return null;
    const novo = (await r.json()) as Estado;
    setEstado(novo);
    return novo;
  }, [livroId]);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/livros/${livroId}/xray`)
      .then((r) => r.json() as Promise<Estado>)
      .then((e) => {
        if (vivo) setEstado(e);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [livroId]);

  const gerando = estado?.estado === "gerando";
  useEffect(() => {
    if (!gerando) return;
    const relogio = setInterval(consultar, 3000);
    return () => clearInterval(relogio);
  }, [gerando, consultar]);

  async function fazer() {
    setEstado((e) => ({ estado: "gerando", erro: null, itens: e?.itens ?? [] }));
    const r = await fetch(`/api/livros/${livroId}/xray`, { method: "POST" }).catch(() => null);
    if (r?.ok) setEstado(await r.json());
  }

  if (!estado) return <p className="text-[13px] text-(--l-tinta-2)">Carregando…</p>;

  if (estado.estado === "gerando") {
    return (
      <p className="flex items-start gap-2 text-[13px] leading-relaxed text-(--l-tinta-2)" role="status">
        <Sparkles className="mt-0.5 size-4 shrink-0 animate-pulse" aria-hidden="true" />
        A IA está lendo o livro para montar o X-Ray. Leva um ou dois minutos — pode
        continuar lendo.
      </p>
    );
  }

  if (estado.itens.length === 0) {
    return (
      <div className="text-[13px] leading-relaxed">
        <p className="text-(--l-tinta-2)">
          O X-Ray lista as pessoas, os lugares e os termos do livro, com uma
          explicação curta de cada um — para não se perder em quem é quem.
        </p>
        {estado.erro && <p className="mt-2 text-perigo">{estado.erro}</p>}
        <button
          type="button"
          onClick={fazer}
          className="mt-3 flex h-9 items-center gap-2 rounded-full bg-(--acento) px-4 text-[13px] font-semibold text-white"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          {estado.erro ? "Tentar de novo" : "Fazer o X-Ray"}
        </button>
      </div>
    );
  }

  const itens = estado.itens.filter((i) => filtro === "todos" || i.tipo === filtro);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {TIPOS.map((t) => {
          const quantos = t.valor === "todos" ? estado.itens.length : estado.itens.filter((i) => i.tipo === t.valor).length;
          if (!quantos) return null;
          return (
            <button
              key={t.valor}
              type="button"
              aria-pressed={filtro === t.valor}
              onClick={() => setFiltro(t.valor)}
              className="rounded-full border border-(--l-fio) px-2.5 py-1 text-[12px] aria-pressed:border-(--acento) aria-pressed:font-semibold"
            >
              {t.rotulo} <span className="text-(--l-tinta-2) tabular-nums">{quantos}</span>
            </button>
          );
        })}
      </div>

      <ul className="space-y-0.5">
        {itens.map((item) => {
          const Icone = ICONE[item.tipo];
          const expandido = aberto === item.nome;
          return (
            <li key={`${item.tipo}-${item.nome}`} className="rounded-lg hover:bg-(--l-realce)">
              <button
                type="button"
                onClick={() => setAberto(expandido ? null : item.nome)}
                aria-expanded={expandido}
                className="flex w-full items-start gap-2 px-2 py-2 text-left"
              >
                <Icone className="mt-0.5 size-3.5 shrink-0 text-(--l-tinta-2)" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-bold">{item.nome}</span>
                  <span
                    className={`mt-0.5 block text-[12.5px] leading-snug text-(--l-tinta-2) ${expandido ? "" : "line-clamp-2"}`}
                  >
                    {item.descricao}
                  </span>
                </span>
              </button>
              {expandido && (
                <button
                  type="button"
                  onClick={() => aoBuscar(item.nome)}
                  className="mb-2 ml-7 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] font-semibold text-(--l-realce-tinta)"
                >
                  <Search className="size-3.5" aria-hidden="true" />
                  Ver no livro
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={fazer}
        className="mt-4 text-[11.5px] text-(--l-tinta-2) underline-offset-2 hover:underline"
      >
        refazer o X-Ray
      </button>
    </div>
  );
}
