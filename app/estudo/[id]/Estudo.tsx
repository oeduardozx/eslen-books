"use client";

import { ArrowLeft, BookOpen, ChevronDown, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Artigos from "./Artigos";
import Flashcards from "./Flashcards";
import { fotografarPaginas } from "./fotografar";
import Mapas from "./Mapas";
import Perguntas from "./Perguntas";
import Professor from "./Professor";
import ReconhecerTexto, { type SituacaoOcr } from "./ReconhecerTexto";

export type Livro = {
  id: string;
  title: string;
  author: string | null;
  format: string;
  totalPages: number | null;
};

export type Tarefa = {
  id: string;
  tipo: string;
  fonte: string;
  estado: string;
  erro: string | null;
  resultadoId: string | null;
  criadaEm: string;
};

export type Dados = {
  tarefas: Tarefa[];
  artigos: { id: string; titulo: string; atualizadoEm: string; trecho: string; palavras: number }[];
  mapas: { id: string; titulo: string; fonte: string; criadoEm: string }[];
  questionarios: {
    id: string;
    titulo: string;
    fonte: string;
    acertos: number | null;
    total: number;
    criadoEm: string;
  }[];
  /// Quantos cartões o livro tem, e quantos são pra hoje.
  flashcards: { total: number; hoje: number };
};

export type Fonte =
  | { tipo: "livro" }
  | { tipo: "capitulo"; indice: number }
  | { tipo: "paginas"; de: number; ate: number }
  | { tipo: "grifos" };

export type Aba = "professor" | "artigos" | "mapas" | "perguntas" | "flashcards";
type TipoGeracao = "mapa" | "perguntas" | "artigo" | "flashcards";

const NOMES: Record<string, string> = {
  mapa: "mapa mental",
  perguntas: "perguntas",
  artigo: "rascunho de artigo",
  flashcards: "flashcards",
};

/// O estudo de um livro. No centro, a conversa com o professor; recolhidas
/// atrás de "Ferramentas", as outras: artigos (escritos pela pessoa, com
/// rascunho da IA quando quiser), mapas mentais, perguntas e flashcards
/// feitos pela IA em cima do texto do livro. As gerações rodam no servidor;
/// a tela só acompanha.
export default function Estudo({
  livro,
  capitulos,
  ocr,
  temGrifos,
  abaInicial,
  inicial,
}: {
  livro: Livro;
  capitulos: string[];
  ocr: SituacaoOcr | null;
  temGrifos: boolean;
  abaInicial: Aba;
  inicial: Dados;
}) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [ferramentas, setFerramentas] = useState(abaInicial !== "professor");
  const [dados, setDados] = useState<Dados>(inicial);
  const [abertos, setAbertos] = useState<Record<Aba, string | null>>({
    professor: null,
    // Só marca o artigo que a IA acabou de escrever.
    artigos: null,
    mapas: inicial.mapas[0]?.id ?? null,
    perguntas: inicial.questionarios[0]?.id ?? null,
    flashcards: null,
  });
  /// Sobe quando uma geração de cartões termina: a aba busca o baralho de novo.
  const [versaoCartoes, setVersaoCartoes] = useState(0);
  const [erroPedido, setErroPedido] = useState<string | null>(null);
  const [fotografando, setFotografando] = useState<string | null>(null);

  const rodando = dados.tarefas.some((t) => t.estado === "rodando");
  const antes = useRef(new Map(inicial.tarefas.map((t) => [t.id, t.estado])));

  const atualizar = useCallback(async () => {
    const r = await fetch(`/api/livros/${livro.id}/estudo`).catch(() => null);
    if (!r?.ok) return;
    const novos = (await r.json()) as Dados;
    // Tarefa que acabou de ficar pronta: abre o resultado na aba dela.
    for (const t of novos.tarefas) {
      if (antes.current.get(t.id) === "rodando" && t.estado === "pronto" && t.resultadoId) {
        const destino: Aba =
          t.tipo === "mapa"
            ? "mapas"
            : t.tipo === "perguntas"
              ? "perguntas"
              : t.tipo === "flashcards"
                ? "flashcards"
                : "artigos";
        if (destino === "flashcards") setVersaoCartoes((v) => v + 1);
        setAbertos((a) => ({ ...a, [destino]: t.resultadoId }));
        // No meio da conversa, não puxa a pessoa para outra tela.
        setAba((atual) => (atual === "professor" ? atual : destino));
      }
    }
    antes.current = new Map(novos.tarefas.map((t) => [t.id, t.estado]));
    setDados(novos);
  }, [livro.id]);

  // Enquanto houver geração rodando, confere a cada 4 segundos.
  useEffect(() => {
    if (!rodando) return;
    const intervalo = window.setInterval(atualizar, 4000);
    return () => window.clearInterval(intervalo);
  }, [rodando, atualizar]);

  async function pedir(tipo: TipoGeracao, fonte: Fonte, foco: string) {
    setErroPedido(null);
    const enviar = (imagens?: unknown[]) =>
      fetch(`/api/livros/${livro.id}/estudo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo, fonte, foco: foco.trim() || null, imagens }),
      });

    let r = await enviar().catch(() => null);
    let json = r ? await r.json().catch(() => ({})) : {};

    // Livro escaneado: fotografa as páginas aqui e manda de novo, com as fotos.
    if (r?.status === 422 && json.semTexto && json.paginas?.length <= 20) {
      const paginas: number[] = json.paginas;
      setFotografando(`fotografando as páginas… 0 de ${paginas.length}`);
      try {
        const fotos = await fotografarPaginas(livro.id, paginas, (n) =>
          setFotografando(`fotografando as páginas… ${n} de ${paginas.length}`),
        );
        r = await enviar(fotos).catch(() => null);
        json = r ? await r.json().catch(() => ({})) : {};
      } finally {
        setFotografando(null);
      }
    }

    if (!r?.ok) {
      setErroPedido(json.erro ?? "Não deu para começar. Tente de novo.");
      return;
    }
    antes.current.set(json.id, "rodando");
    setDados((d) => ({ ...d, tarefas: [json as Tarefa, ...d.tarefas] }));
  }

  async function dispensar(id: string) {
    setDados((d) => ({ ...d, tarefas: d.tarefas.filter((t) => t.id !== id) }));
    await fetch(`/api/tarefas/${id}`, { method: "DELETE" }).catch(() => {});
  }

  const visiveis = dados.tarefas.filter(
    (t) => t.estado === "rodando" || t.estado === "erro",
  );

  const abas: { valor: Aba; rotulo: string; n: number | null }[] = [
    { valor: "professor", rotulo: "Conversa", n: null },
    { valor: "artigos", rotulo: "Artigos", n: dados.artigos.length },
    { valor: "mapas", rotulo: "Mapas mentais", n: dados.mapas.length },
    { valor: "perguntas", rotulo: "Perguntas", n: dados.questionarios.length },
    { valor: "flashcards", rotulo: "Flashcards", n: dados.flashcards.total },
  ];

  const comum = {
    livro,
    capitulos,
    temGrifos,
    pedir,
    ocupado: Boolean(fotografando),
  };

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-fio-areia bg-areia px-6">
        <Link
          href="/"
          className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] text-tinta-2 hover:bg-barra hover:text-tinta"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Biblioteca
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px] font-extrabold text-tinta">{livro.title}</p>
          {livro.author && <p className="truncate text-[12px] text-tinta-2">{livro.author}</p>}
        </div>
        <Link
          href={`/ler/${livro.id}`}
          className="flex items-center gap-1.5 rounded-full border border-fio-forte px-3.5 py-1.5 text-[12.5px] font-semibold text-tinta hover:bg-barra"
        >
          <BookOpen className="size-4" aria-hidden="true" /> Abrir o livro
        </Link>
      </header>

      <main className="margem min-h-[calc(100dvh-4rem)] pt-5 pr-4 pb-24 pl-9 sm:py-6 sm:pr-8 sm:pl-12">
        <div className="entrada mx-auto max-w-6xl">
          <h1 className="sr-only">Estudo de {livro.title}</h1>
          <div className="mb-3 flex items-center gap-3">
            <p aria-hidden="true" className="t-mao flex-1 text-[28px]">
              estudo ↓
            </p>
            <button
              type="button"
              aria-expanded={ferramentas}
              onClick={() => {
                setFerramentas((f) => !f);
                if (ferramentas) setAba("professor");
              }}
              className="flex h-8 items-center gap-1.5 rounded-full border border-fio-forte/70 px-3 text-[12.5px] font-semibold text-tinta hover:bg-barra"
            >
              Ferramentas
              {dados.flashcards.hoje > 0 && !ferramentas && (
                <span
                  title="flashcards pra revisar hoje"
                  className="rounded-full bg-acento px-1.5 py-px text-[10.5px] font-bold text-white tabular-nums"
                >
                  {dados.flashcards.hoje}
                </span>
              )}
              <ChevronDown
                className={`size-3.5 transition-transform ${ferramentas ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {ferramentas && (
          <div role="tablist" className="onda-baixo mb-5 flex items-center gap-6 overflow-x-auto pb-4 whitespace-nowrap [scrollbar-width:none]">
            {abas.map((a) => (
              <button
                key={a.valor}
                role="tab"
                type="button"
                aria-selected={aba === a.valor}
                onClick={() => setAba(a.valor)}
                className={`text-[14px] transition-colors ${
                  aba === a.valor
                    ? "marca-texto font-semibold text-tinta"
                    : "text-tinta-2 hover:text-tinta"
                }`}
              >
                {a.rotulo}
                {a.n !== null && (
                  <span className="ml-1.5 text-[11px] font-medium text-tinta-2 tabular-nums">
                    {a.n}
                  </span>
                )}
                {a.valor === "flashcards" && dados.flashcards.hoje > 0 && (
                  <span
                    title="pra revisar hoje"
                    className="ml-1.5 rounded-full bg-acento px-1.5 py-px text-[10.5px] font-bold text-white tabular-nums"
                  >
                    {dados.flashcards.hoje}
                  </span>
                )}
              </button>
            ))}
          </div>
          )}

          {ocr && <ReconhecerTexto livro={livro.id} inicial={ocr} />}

          {(visiveis.length > 0 || fotografando || erroPedido) && (
            <div className="mb-5 space-y-2" aria-live="polite">
              {fotografando && (
                <Aviso icone={<Loader2 className="size-4 animate-spin" />}>{fotografando}</Aviso>
              )}
              {erroPedido && (
                <Aviso erro aoFechar={() => setErroPedido(null)}>
                  {erroPedido}
                </Aviso>
              )}
              {visiveis.map((t) =>
                t.estado === "rodando" ? (
                  <Aviso key={t.id} icone={<Loader2 className="size-4 animate-spin" />}>
                    Gerando {NOMES[t.tipo]} · {t.fonte}
                    <span className="text-tinta-2">
                      {" "}
                      — pode levar alguns minutos; pode sair da página que continua.
                    </span>
                  </Aviso>
                ) : (
                  <Aviso key={t.id} erro aoFechar={() => dispensar(t.id)}>
                    Não deu para gerar {NOMES[t.tipo]} ({t.fonte}): {t.erro}
                  </Aviso>
                ),
              )}
            </div>
          )}

          {aba === "professor" && <Professor livro={livro} />}
          {aba === "artigos" && (
            <Artigos
              {...comum}
              artigos={dados.artigos}
              aberto={abertos.artigos}
            />
          )}
          {aba === "mapas" && (
            <Mapas
              {...comum}
              mapas={dados.mapas}
              aberto={abertos.mapas}
              abrir={(id) => setAbertos((a) => ({ ...a, mapas: id }))}
              aoMudar={atualizar}
            />
          )}
          {aba === "flashcards" && (
            <Flashcards {...comum} versao={versaoCartoes} aoMudar={atualizar} />
          )}
          {aba === "perguntas" && (
            <Perguntas
              {...comum}
              questionarios={dados.questionarios}
              aberto={abertos.perguntas}
              abrir={(id) => setAbertos((a) => ({ ...a, perguntas: id }))}
              aoMudar={atualizar}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Aviso({
  children,
  icone,
  erro,
  aoFechar,
}: {
  children: React.ReactNode;
  icone?: React.ReactNode;
  erro?: boolean;
  aoFechar?: () => void;
}) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] ${
        erro ? "bg-perigo-fundo text-perigo" : "bg-acento-fundo text-acento-forte"
      }`}
    >
      {icone && <span className="mt-0.5 shrink-0">{icone}</span>}
      <p className="flex-1 leading-snug">{children}</p>
      {aoFechar && (
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Dispensar"
          className="shrink-0 rounded-full p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/// "De onde a IA tira o conteúdo" e o botão de gerar — igual para mapa,
/// perguntas e rascunho de artigo.
export function PedidoIA({
  livro,
  capitulos,
  temGrifos,
  rotulo,
  acao,
  aoPedir,
  ocupado,
  focoPlaceholder,
}: {
  livro: Livro;
  capitulos: string[];
  temGrifos: boolean;
  rotulo: string;
  acao: string;
  aoPedir: (fonte: Fonte, foco: string) => Promise<void>;
  ocupado: boolean;
  focoPlaceholder: string;
}) {
  const ehPdf = livro.format === "PDF";
  const [tipo, setTipo] = useState<Fonte["tipo"]>(capitulos.length ? "capitulo" : "livro");
  const [indice, setIndice] = useState(0);
  const [de, setDe] = useState(1);
  const [ate, setAte] = useState(Math.min(livro.totalPages ?? 20, 20));
  const [foco, setFoco] = useState("");
  const [enviando, setEnviando] = useState(false);

  const fonte: Fonte =
    tipo === "capitulo"
      ? { tipo, indice }
      : tipo === "paginas"
        ? { tipo, de, ate }
        : tipo === "grifos"
          ? { tipo }
          : { tipo: "livro" };

  const chip = (valor: Fonte["tipo"], texto: string, desligado = false) => (
    <button
      type="button"
      disabled={desligado}
      aria-pressed={tipo === valor}
      onClick={() => setTipo(valor)}
      className={`rounded-full border px-3 py-1 text-[12.5px] transition-colors disabled:opacity-40 ${
        tipo === valor
          ? "border-acento bg-acento-fundo font-semibold text-acento-forte"
          : "border-fio-forte/60 text-tinta-2 hover:text-tinta"
      }`}
    >
      {texto}
    </button>
  );

  return (
    <div className="rounded-[10px] border-[1.5px] border-dashed border-fio-forte/60 bg-papel-cartao p-4">
      <p className="t-mao text-[21px]">{rotulo}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {chip("livro", "livro inteiro")}
        {capitulos.length > 0 && chip("capitulo", "capítulo")}
        {ehPdf && chip("paginas", "páginas")}
        {chip("grifos", temGrifos ? "só meus grifos" : "só meus grifos (nenhum ainda)", !temGrifos)}
      </div>

      {tipo === "capitulo" && (
        <select
          value={indice}
          onChange={(e) => setIndice(Number(e.target.value))}
          aria-label="Capítulo"
          className="mt-2.5 h-9 w-full max-w-md rounded-md border border-fio-forte bg-papel-cartao px-2.5 text-[13px] text-tinta"
        >
          {capitulos.map((c, i) => (
            <option key={i} value={i}>
              {c}
            </option>
          ))}
        </select>
      )}
      {tipo === "paginas" && (
        <div className="mt-2.5 flex items-center gap-2 text-[13px] text-tinta-2">
          da página
          <input
            type="number"
            min={1}
            max={livro.totalPages ?? undefined}
            value={de}
            onChange={(e) => setDe(Number(e.target.value))}
            aria-label="Página inicial"
            className="h-9 w-20 rounded-md border border-fio-forte bg-papel-cartao px-2 text-tinta tabular-nums"
          />
          até
          <input
            type="number"
            min={de}
            max={livro.totalPages ?? undefined}
            value={ate}
            onChange={(e) => setAte(Number(e.target.value))}
            aria-label="Página final"
            className="h-9 w-20 rounded-md border border-fio-forte bg-papel-cartao px-2 text-tinta tabular-nums"
          />
        </div>
      )}
      {tipo === "livro" && (
        <p className="mt-2 text-[12px] text-tinta-2">
          O livro inteiro vai junto: leva alguns minutos e gasta bem mais do seu limite do Pro
          que um capítulo.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={foco}
          onChange={(e) => setFoco(e.target.value)}
          placeholder={focoPlaceholder}
          aria-label="No que focar (opcional)"
          maxLength={300}
          className="h-9 min-w-56 flex-1 rounded-md border border-fio-forte bg-papel-cartao px-3 text-[13px] text-tinta placeholder:text-tinta-2"
        />
        <button
          type="button"
          disabled={enviando || ocupado}
          onClick={async () => {
            setEnviando(true);
            await aoPedir(fonte, foco);
            setEnviando(false);
          }}
          className="h-9 rounded-full bg-acento px-5 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {enviando ? "Pedindo…" : acao}
        </button>
      </div>
      <p className="mt-2 text-[11px] text-tinta-2">
        Sonnet no esforço extra, pelo seu plano Pro · usa só o texto deste livro
      </p>
    </div>
  );
}
