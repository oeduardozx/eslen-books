"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type LivroEditavel = {
  id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  publishedAt: string | null;
  isbn: string | null;
  language: string | null;
  description: string | null;
  rating: number | null;
  status: string;
  totalPages: number | null;
  tags: string[];
  format: string;
  temCapa: boolean;
  percent: number;
  location: string | null;
  categoriaId?: string | null;
};

const NOVA = "__nova";

function Campo({
  rotulo,
  children,
  dica,
}: {
  rotulo: string;
  children: React.ReactNode;
  dica?: string;
}) {
  return (
    <label className="mb-3 flex flex-col gap-1">
      <span className="text-[10px] font-semibold tracking-[0.13em] text-tinta-2 uppercase">
        {rotulo}
      </span>
      {children}
      {dica && <span className="t-meta text-tinta-2">{dica}</span>}
    </label>
  );
}

const CONTROLE =
  "h-8 w-full rounded-md border border-fio-forte bg-papel-cartao px-2.5 text-[13px] text-tinta outline-none focus-visible:border-acento focus-visible:ring-3 focus-visible:ring-acento/40";

export default function EditarLivro({
  livro,
  aoFechar,
  categorias = [],
  nomeSemCategoria,
}: {
  livro: LivroEditavel;
  aoFechar: () => void;
  categorias?: { id: string; nome: string }[];
  /// Nome da seção do topo, a dos livros sem categoria.
  nomeSemCategoria?: string;
}) {
  const router = useRouter();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [categoria, setCategoria] = useState(livro.categoriaId ?? "");
  const [nomeNova, setNomeNova] = useState("");

  const [novaCapa, setNovaCapa] = useState<File | null>(null);
  const [removerCapa, setRemoverCapa] = useState(false);

  // "Usar a primeira página" grava na hora, sem esperar o Salvar: é uma
  // operação sobre o arquivo, não um campo do formulário. A versão muda a URL
  // da prévia para o navegador buscar a capa nova.
  const [gerando, setGerando] = useState(false);
  const [versaoCapa, setVersaoCapa] = useState(0);
  const temCapa = livro.temCapa || versaoCapa > 0;

  async function usarPrimeiraPagina() {
    setErro(null);
    setGerando(true);
    try {
      const { refazerCapaDoPdf } = await import("@/lib/analisar-pdf");
      await refazerCapaDoPdf(livro.id);
      setNovaCapa(null);
      setRemoverCapa(false);
      setVersaoCapa(Date.now());
      router.refresh();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar a capa.");
    } finally {
      setGerando(false);
    }
  }

  // A prévia é um blob criado na hora; sem revogar, ele vaza a cada troca.
  const previa = useMemo(
    () => (novaCapa ? URL.createObjectURL(novaCapa) : null),
    [novaCapa],
  );
  useEffect(() => {
    if (!previa) return;
    return () => URL.revokeObjectURL(previa);
  }, [previa]);

  const ehPdf = livro.format === "PDF";
  const paginaAtual =
    ehPdf && livro.location && Number.isFinite(Number(livro.location))
      ? String(Math.round(Number(livro.location)))
      : "";

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") aoFechar();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setSalvando(true);

    const form = new FormData(evento.currentTarget);
    const texto = (campo: string) => {
      const valor = (form.get(campo) as string | null)?.trim();
      return valor ? valor : null;
    };
    const nota = Number(form.get("rating"));

    const totalTexto = texto("totalPages");
    const total = totalTexto ? Math.round(Number(totalTexto)) : null;

    // A posição é guardada de formas diferentes: PDF grava o número da
    // página, EPUB grava um CFI que não tem equivalente em página. Por isso
    // o PDF ajusta página e porcentagem juntas e o EPUB só a porcentagem.
    let location: string | null | undefined;
    let percent: number | undefined;

    if (ehPdf) {
      const cru = texto("pagina");
      if (cru === null) {
        location = null;
        percent = 0;
      } else {
        const n = Math.max(1, Math.round(Number(cru)));
        if (Number.isFinite(n)) {
          location = String(n);
          percent = total && total > 0 ? Math.min(1, n / total) : undefined;
        }
      }
    } else {
      const cru = texto("percentual");
      if (cru !== null) {
        const n = Number(cru);
        if (Number.isFinite(n)) percent = Math.min(1, Math.max(0, n / 100));
      }
    }

    // Categoria nova escolhida no próprio formulário: cria primeiro, para ter
    // o id que vai no livro.
    let categoriaId: string | null = categoria || null;
    if (categoria === NOVA) {
      const nome = nomeNova.trim();
      if (!nome) {
        setErro("Dê um nome à categoria nova.");
        setSalvando(false);
        return;
      }
      const criada = await fetch("/api/categorias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (!criada) {
        setErro("Não foi possível criar a categoria.");
        setSalvando(false);
        return;
      }
      categoriaId = criada.id;
    }

    const resposta = await fetch(`/api/livros/${livro.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoriaId,
        title: (form.get("title") as string).trim(),
        author: texto("author"),
        publisher: texto("publisher"),
        publishedAt: texto("publishedAt"),
        isbn: texto("isbn"),
        language: texto("language"),
        description: texto("description"),
        rating: nota >= 1 && nota <= 10 ? nota : null,
        totalPages: total && total > 0 ? total : null,
        location,
        percent,
        tags: (texto("tags") ?? "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    }).catch(() => null);

    if (!resposta?.ok) {
      setSalvando(false);
      const corpo = await resposta?.json().catch(() => null);
      setErro(corpo?.erro ?? "Não foi possível salvar.");
      return;
    }

    // A capa vai em requisição própria: é um arquivo binário, não cabe no
    // JSON dos metadados.
    if (novaCapa) {
      const r = await fetch(`/api/livros/${livro.id}/capa?substituir=1`, {
        method: "PUT",
        headers: { "Content-Type": novaCapa.type || "image/png" },
        body: novaCapa,
      }).catch(() => null);

      if (!r?.ok) {
        setSalvando(false);
        const corpo = await r?.json().catch(() => null);
        setErro(corpo?.erro ?? "O texto foi salvo, mas a capa não subiu.");
        return;
      }
    } else if (removerCapa && temCapa) {
      await fetch(`/api/livros/${livro.id}/capa`, { method: "DELETE" }).catch(
        () => {},
      );
    }

    setSalvando(false);
    router.refresh();
    aoFechar();
  }

  const mostraCapa = !removerCapa && (previa || temCapa);

  // Direto no <body>: aberta de dentro da ficha da mesa, a janela ficava
  // presa na coluna da direita em vez de ocupar o meio da tela.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Editar ${livro.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-tinta/35 p-6"
    >
      <form
        onSubmit={salvar}
        className="my-auto w-[min(36rem,100%)] rounded-xl border border-fio bg-papel-cartao p-7 shadow-[0_18px_44px_-14px_rgba(35,32,26,.35)]"
      >
        <h2 className="mb-5 border-b border-fio pb-3 font-serif text-[17px] text-tinta">
          Editar livro
        </h2>

        {erro && (
          <p className="t-meta mb-4 text-perigo" role="alert">
            {erro}
          </p>
        )}

        <div className="mb-5 flex gap-4">
          <div className="w-24 shrink-0">
            {mostraCapa ? (
              // A capa vem da rota da aplicação, não de public/.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  previa ??
                  `/api/livros/${livro.id}/capa${versaoCapa ? `?v=${versaoCapa}` : ""}`
                }
                alt=""
                className="capa aspect-2/3 w-full object-cover"
              />
            ) : (
              <span className="flex aspect-2/3 w-full items-center justify-center rounded-[3px] border border-dashed border-fio-forte text-center text-[10px] text-tinta-2">
                sem capa
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-2 self-center">
            <label className="inline-flex">
              <span className="inline-flex h-8 cursor-pointer items-center rounded-md border border-fio-forte px-3.5 text-[13px] text-tinta hover:bg-barra">
                {temCapa ? "Trocar capa" : "Escolher capa"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                onChange={(e) => {
                  setNovaCapa(e.target.files?.[0] ?? null);
                  setRemoverCapa(false);
                }}
              />
            </label>

            {ehPdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                disabled={gerando}
                onClick={usarPrimeiraPagina}
              >
                {gerando ? "Gerando…" : "Usar a primeira página"}
              </Button>
            )}

            {(temCapa || novaCapa) && !removerCapa && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start px-2"
                onClick={() => {
                  setNovaCapa(null);
                  setRemoverCapa(temCapa);
                }}
              >
                Remover
              </Button>
            )}

            {removerCapa && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start px-2"
                onClick={() => setRemoverCapa(false)}
              >
                Desfazer remoção
              </Button>
            )}

            <span className="t-meta text-tinta-2">
              JPG, PNG, WEBP ou GIF, até 8 MB. Sem capa, o cartão desenha uma.
            </span>
          </div>
        </div>

        <Campo rotulo="Título">
          <Input name="title" defaultValue={livro.title} required />
        </Campo>

        <Campo
          rotulo="Categoria"
          dica="Cada categoria vira uma seção na biblioteca, abaixo dos livros sem categoria."
        >
          <div className="flex gap-2">
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              aria-label="Categoria"
              className={CONTROLE}
            >
              <option value="">
                {nomeSemCategoria && nomeSemCategoria !== "sem categoria"
                  ? `${nomeSemCategoria} (sem categoria)`
                  : "Sem categoria"}
              </option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
              <option value={NOVA}>+ Nova categoria…</option>
            </select>
            {categoria === NOVA && (
              <Input
                autoFocus
                value={nomeNova}
                onChange={(e) => setNomeNova(e.target.value)}
                placeholder="Nome da categoria"
                aria-label="Nome da categoria nova"
                maxLength={60}
              />
            )}
          </div>
        </Campo>

        <div className="grid gap-x-4 sm:grid-cols-2">
          <Campo rotulo="Autor">
            <Input name="author" defaultValue={livro.author ?? ""} />
          </Campo>
          <Campo rotulo="Editora">
            <Input name="publisher" defaultValue={livro.publisher ?? ""} />
          </Campo>
          <Campo rotulo="Publicação">
            <Input
              name="publishedAt"
              defaultValue={livro.publishedAt ?? ""}
              placeholder="2026 ou 2026-01-01"
            />
          </Campo>
          <Campo rotulo="ISBN">
            <Input name="isbn" defaultValue={livro.isbn ?? ""} />
          </Campo>
          <Campo rotulo="Idioma">
            <Input name="language" defaultValue={livro.language ?? ""} />
          </Campo>
          <Campo rotulo="Nota">
            <select
              name="rating"
              defaultValue={livro.rating ?? ""}
              className={CONTROLE}
            >
              <option value="">Sem nota</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}/10
                </option>
              ))}
            </select>
          </Campo>

          <Campo rotulo="Total de páginas">
            <Input
              name="totalPages"
              type="number"
              min={1}
              max={100000}
              defaultValue={livro.totalPages ?? ""}
            />
          </Campo>

          {ehPdf ? (
            <Campo
              rotulo="Página atual"
              dica="Onde o livro vai abrir da próxima vez."
            >
              <Input
                name="pagina"
                type="number"
                min={1}
                max={100000}
                defaultValue={paginaAtual}
                placeholder="não iniciado"
              />
            </Campo>
          ) : (
            <Campo
              rotulo="Progresso (%)"
              dica="Ajusta só o que a estante mostra: o EPUB reabre onde você parou."
            >
              <Input
                name="percentual"
                type="number"
                min={0}
                max={100}
                defaultValue={
                  livro.percent > 0 ? Math.round(livro.percent * 100) : ""
                }
                placeholder="0"
              />
            </Campo>
          )}
        </div>

        <Campo rotulo="Etiquetas">
          <Input
            name="tags"
            defaultValue={livro.tags.join(", ")}
            placeholder="separadas por vírgula"
          />
        </Campo>

        <Campo rotulo="Descrição">
          <textarea
            name="description"
            rows={4}
            defaultValue={livro.description ?? ""}
            className={`${CONTROLE} h-auto py-2`}
          />
        </Campo>

        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
