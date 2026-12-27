"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Star } from "lucide-react";
import { useState } from "react";
import CapaGerada from "./CapaGerada";
import EbookDoPdf from "./EbookDoPdf";
import EditarLivro from "./EditarLivro";
import ImagemCapa from "./ImagemCapa";
import NotaDe10 from "./NotaDe10";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { posicao } from "@/lib/posicao";
import { SEM_CATEGORIA, type Categoria, type LivroMesa } from "./Mesa";

const ROTULO_STATUS: Record<string, string> = {
  quero_ler: "Quero ler",
  lendo: "Lendo",
  lido: "Lido",
};

/// O livro em foco, na coluna da direita da mesa.
///
/// É aqui que mora tudo que antes aparecia no passar do mouse sobre a capa —
/// retomar, favoritar, mudar a situação, editar, remover. A grade fica limpa
/// e as ações ficam num lugar só, sempre no mesmo canto.
export default function PainelLivro({
  livro,
  categorias = [],
  nomeSemCategoria,
  aoRemover,
}: {
  livro: LivroMesa;
  categorias?: Categoria[];
  /// Nome da seção do topo, a dos livros sem categoria.
  nomeSemCategoria?: string;
  aoRemover: (livro: LivroMesa) => void;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const { porcentagem, total, pagina, concluido, emLeitura } = posicao(livro);

  async function alterar(mudanca: Record<string, unknown>) {
    setOcupado(true);
    await fetch(`/api/livros/${livro.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mudanca),
    }).catch(() => {});
    setOcupado(false);
    router.refresh();
  }

  // Sem janela de confirmação: a mesa tira o livro da tela na hora e mostra
  // um "Desfazer" por alguns segundos antes de apagar de verdade.
  function remover() {
    aoRemover(livro);
  }

  // O rótulo do botão diz o que vai acontecer ao clicar, não o estado — e
  // fala do jeito de quem usa, não de manual.
  const acao = concluido
    ? "Ler de novo"
    : emLeitura
      ? "Continuar daqui"
      : "Bora começar";

  const onde = concluido
    ? "Concluído"
    : emLeitura
      ? total > 0 && pagina > 0
        ? `Página ${pagina} de ${total} · ${porcentagem}%`
        : `${porcentagem}% lido`
      : total > 0
        ? `${total} páginas · não iniciado`
        : "Não iniciado";

  const detalhes: [string, string][] = [
    [
      "Categoria",
      categorias.find((c) => c.id === livro.categoriaId)?.nome ??
        // Nome próprio na seção do topo aparece; o "sem categoria" padrão, não.
        (nomeSemCategoria !== SEM_CATEGORIA ? (nomeSemCategoria ?? "") : ""),
    ],
    ["Editora", livro.publisher ?? ""],
    ["Publicação", livro.publishedAt ?? ""],
    ["Idioma", livro.language ?? ""],
    ["Formato", livro.format],
  ].filter(([, v]) => v) as [string, string][];

  // A anotação à mão diz onde você está com a sua voz; a linha de forma logo
  // abaixo repete o número exato. Letra à mão nunca carrega número sozinha.
  const anotacao = concluido
    ? "terminei esse!"
    : emLeitura
      ? pagina > 0
        ? `parei na pág. ${pagina} →`
        : "tô lendo esse →"
      : "ainda não comecei";

  return (
    <div className="entrada px-6 pt-1 pb-6">
      {/* Cabeçalho da ficha, acima do fio vermelho que a `.ficha` desenha a
          46px do topo — por isso a altura fixa. */}
      <p className="t-mao h-10 text-[20px] leading-10 text-margem-tinta">
        ficha nº {String(livro.tombo).padStart(3, "0")}
      </p>

      {/* A capa presa com um pedaço de fita, como recorte colado no caderno. */}
      <div className="relative mx-auto mt-8 w-40 rotate-[-1.5deg]">
        <span aria-hidden="true" className="fita" />
        {livro.temCapa ? (
          <ImagemCapa
            id={livro.id}
            className="capa aspect-2/3 w-full object-cover"
          />
        ) : (
          <span className="capa block">
            <CapaGerada
              id={livro.id}
              titulo={livro.title}
              formato={livro.format}
            />
          </span>
        )}
      </div>

      <h2 className="mt-6 text-[19px] leading-tight font-extrabold tracking-[-0.01em] text-tinta">
        {livro.title}
      </h2>
      {livro.author && (
        <p className="t-corpo mt-1 text-tinta-2">{livro.author}</p>
      )}

      {/* Onde você parou, num post-it colado na ficha. A barra de progresso
          ficou só na grade: aqui o número já está escrito por extenso. */}
      <div className="post-it mt-5">
        <p
          className={`t-mao text-[22px] leading-none ${concluido ? "text-verde" : "text-acento"}`}
        >
          {anotacao}
        </p>
        <p className="t-meta mt-2 text-tinta-2">
          {onde}
          {livro.ultimaLeitura && !concluido && ` · lido ${livro.ultimaLeitura}`}
        </p>
      </div>

      {/* Base UI: o polimorfismo é via `render`, e ao renderizar como âncora
          é preciso declarar `nativeButton={false}` — senão ele assume
          semântica de <button> que o elemento não tem. */}
      <Button
        className="mt-5 h-10 w-full rounded-full text-[13px] font-semibold"
        nativeButton={false}
        render={<Link href={`/ler/${livro.id}`} />}
      >
        {acao}
      </Button>
      {/* O estudo deste livro: artigos, mapas mentais e perguntas. */}
      <Link
        href={`/estudo/${livro.id}`}
        className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-fio-forte text-[13px] font-semibold text-tinta transition-colors hover:border-acento hover:text-acento-forte"
      >
        <GraduationCap className="size-4" aria-hidden="true" />
        Estudar
      </Link>
      {livro.format === "PDF" && <EbookDoPdf pdfId={livro.id} ebookId={livro.ebookId} />}
      {livro.fluidoDe && (
        <p className="t-meta mt-1.5 text-center text-tinta-2">
          e-book feito do PDF ·{" "}
          <Link href={`/ler/${livro.fluidoDe}`} className="underline-offset-2 hover:text-acento-forte hover:underline">
            abrir o PDF
          </Link>
        </p>
      )}

      <NotaDe10 valor={livro.rating} aoMudar={(rating) => alterar({ rating })} />

      <div className="onda-cima mt-6 flex gap-5 pt-5">
        <p className="t-meta text-tinta-2">
          <span className="text-[18px] font-extrabold text-tinta tabular-nums">
            {livro.grifos}
          </span>{" "}
          {livro.grifos === 1 ? "grifo" : "grifos"}
        </p>
        <p className="t-meta text-tinta-2">
          <span className="text-[18px] font-extrabold text-tinta tabular-nums">
            {livro.notas}
          </span>{" "}
          {livro.notas === 1 ? "nota" : "notas"}
        </p>
      </div>

      {(detalhes.length > 0 || livro.tags.length > 0) && (
        <dl className="t-meta onda-cima mt-4 space-y-1.5 pt-5">
          {detalhes.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex gap-3">
              <dt className="w-20 shrink-0 text-tinta-2">{rotulo}</dt>
              <dd className="min-w-0 truncate text-tinta">{valor}</dd>
            </div>
          ))}
          {livro.tags.length > 0 && (
            <div className="flex gap-3">
              <dt className="w-20 shrink-0 text-tinta-2">Etiquetas</dt>
              <dd className="min-w-0 text-tinta">{livro.tags.join(", ")}</dd>
            </div>
          )}
        </dl>
      )}

      <div className="onda-cima mt-4 flex flex-wrap items-center gap-1 pt-5">
        <Button
          variant="ghost"
          size="icon"
          type="button"
          disabled={ocupado}
          aria-pressed={livro.favorite}
          aria-label={
            livro.favorite ? "Remover dos favoritos" : "Marcar como favorito"
          }
          onClick={() => alterar({ favorite: !livro.favorite })}
          className={livro.favorite ? "text-grifo-forte" : "text-tinta-2"}
        >
          <Star fill={livro.favorite ? "currentColor" : "none"} />
        </Button>

        <Select
          value={livro.status}
          disabled={ocupado}
          onValueChange={(v) => v && alterar({ status: v })}
        >
          <SelectTrigger aria-label="Situação da leitura" className="text-[12px]">
            <SelectValue>
              {(valor) => ROTULO_STATUS[String(valor)] ?? "Situação"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ROTULO_STATUS).map(([valor, rotulo]) => (
              <SelectItem key={valor} value={valor}>
                {rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="ghost"
          type="button"
          onClick={() => setEditando(true)}
          className="px-2.5"
        >
          Editar
        </Button>
        <Button
          variant="ghost"
          type="button"
          disabled={ocupado}
          onClick={remover}
          className="px-2.5 hover:bg-perigo-fundo hover:text-perigo"
        >
          Remover
        </Button>
      </div>

      {editando && (
        <EditarLivro
          livro={livro}
          categorias={categorias}
          nomeSemCategoria={nomeSemCategoria}
          aoFechar={() => setEditando(false)}
        />
      )}
    </div>
  );
}
