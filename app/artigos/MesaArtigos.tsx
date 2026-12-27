"use client";

import { Ellipsis, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Lado } from "@/app/componentes/CapaNaGrade";
import CartaoArtigo, { type Andamento } from "./CartaoArtigo";
import FichaArtigo from "./FichaArtigo";
import type { ArtigoMesa, CategoriaArtigo } from "./tipos";

type Situacao = "" | "naolidos" | "lidos" | "favoritos";

const SITUACOES: [Situacao, string][] = [
  ["", "Tudo"],
  ["naolidos", "Não lidos"],
  ["lidos", "Lidos"],
  ["favoritos", "Favoritos"],
];

const LARGURA_MINIMA = 250;
const VAO = 22;

/// Altura aproximada de um cartão, só para repartir entre as colunas sem
/// medir: pelo tamanho do título, do grifo e do trecho.
function alturaEstimada(a: ArtigoMesa, largura: number) {
  const porLinha = largura / 7.5;
  let h = 120 + Math.min(3, Math.ceil(a.titulo.length / (porLinha * 0.85))) * 21;
  if (a.grifo) h += Math.min(5, Math.ceil(a.grifo.length / porLinha)) * 23;
  h += Math.min(a.grifo ? 3 : 5, Math.ceil((a.resumo || a.trecho).length / porLinha)) * 20;
  return h;
}

/// A mesa dos artigos: grade de recortes à esquerda, como mural do
/// Pinterest; o artigo em foco numa ficha à direita, como na biblioteca.
/// A ordem é a que a pessoa monta arrastando os cartões, como as capas dos
/// livros; soltar um cartão numa aba de categoria muda a categoria dele.
export default function MesaArtigos({
  artigos,
  categorias,
  inicial,
  buscando,
}: {
  artigos: ArtigoMesa[];
  categorias: CategoriaArtigo[];
  /// O artigo que começa em foco: o último aberto.
  inicial: string | null;
  buscando: boolean;
}) {
  const router = useRouter();
  const [locais, setLocais] = useState(artigos);
  const [anteriores, setAnteriores] = useState(artigos);
  if (artigos !== anteriores) {
    setAnteriores(artigos);
    setLocais(artigos);
  }

  const [escolhido, setEscolhido] = useState<string | null>(inicial ?? artigos[0]?.id ?? null);
  const [categoria, setCategoria] = useState<string>("");
  const [situacao, setSituacao] = useState<Situacao>("");
  const [andamento, setAndamento] = useState<Record<string, Andamento>>({});

  /* ---------------- filtro ---------------- */

  // Pela posição que a pessoa montou: depois de arrastar, a lista local muda
  // na hora, antes de o servidor responder.
  const ordenados = useMemo(() => [...locais].sort((a, b) => a.ordem - b.ordem), [locais]);
  const daCategoria = useMemo(
    () =>
      ordenados.filter((a) =>
        categoria === "" ? true : categoria === "sem" ? !a.categoriaId : a.categoriaId === categoria,
      ),
    [ordenados, categoria],
  );
  const visiveis = useMemo(
    () =>
      daCategoria.filter((a) =>
        situacao === "naolidos"
          ? !a.lido
          : situacao === "lidos"
            ? a.lido
            : situacao === "favoritos"
              ? a.favorito
              : true,
      ),
    [daCategoria, situacao],
  );
  const contagem = (id: string) =>
    id === "" ? locais.length : id === "sem" ? locais.filter((a) => !a.categoriaId).length : locais.filter((a) => a.categoriaId === id).length;
  const semCategoria = contagem("sem");

  const emFoco = locais.find((a) => a.id === escolhido) ?? visiveis[0] ?? null;

  /* ---------------- as colunas ---------------- */

  const grade = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = grade.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const colunas = useMemo(() => {
    const n = largura ? Math.max(1, Math.floor((largura + VAO) / (LARGURA_MINIMA + VAO))) : 3;
    const larguraColuna = largura ? (largura - VAO * (n - 1)) / n : LARGURA_MINIMA;
    const lista: ArtigoMesa[][] = Array.from({ length: n }, () => []);
    const alturas = new Array(n).fill(0);
    // Cada cartão vai para a coluna mais curta: a ordem continua sendo lida
    // da esquerda para a direita, de cima para baixo.
    for (const a of visiveis) {
      const i = alturas.indexOf(Math.min(...alturas));
      lista[i].push(a);
      alturas[i] += alturaEstimada(a, larguraColuna) + VAO;
    }
    return lista;
  }, [largura, visiveis]);

  /* ---------------- acompanhar os que estão sendo escritos ---------------- */

  const gerandoIds = locais
    .filter((a) => a.estado === "gerando")
    .map((a) => a.id)
    .join(",");
  useEffect(() => {
    if (!gerandoIds) return;
    let vivo = true;
    const olhar = async () => {
      const r = await fetch(`/api/avulsos/andamento?ids=${gerandoIds}`).catch(() => null);
      if (!r?.ok || !vivo) return;
      const lista = (await r.json()) as ({ id: string; estado: string } & Andamento)[];
      setAndamento(Object.fromEntries(lista.map((a) => [a.id, a])));
      if (lista.some((a) => a.estado !== "gerando")) router.refresh();
    };
    olhar();
    const t = window.setInterval(olhar, 2000);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, [gerandoIds, router]);

  // O artigo recém-pedido entra em foco, e o filtro sai do caminho.
  useEffect(() => {
    const novo = (e: Event) => {
      setEscolhido((e as CustomEvent<string>).detail);
      setCategoria("");
      setSituacao("");
    };
    window.addEventListener("eslen:artigo-novo", novo);
    return () => window.removeEventListener("eslen:artigo-novo", novo);
  }, []);

  /* ---------------- ações ---------------- */

  const alterar = useCallback(
    async (id: string, mudanca: Partial<Pick<ArtigoMesa, "favorito" | "nota" | "lido" | "categoriaId">>) => {
      setLocais((l) =>
        l.map((a) =>
          a.id === id ? { ...a, ...mudanca, ...(mudanca.lido === false ? { progresso: 0 } : {}) } : a,
        ),
      );
      await fetch(`/api/avulsos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mudanca.lido === false ? { ...mudanca, progresso: 0 } : mudanca),
      }).catch(() => {});
      router.refresh();
    },
    [router],
  );

  async function refazer(id: string) {
    setLocais((l) => l.map((a) => (a.id === id ? { ...a, estado: "gerando", erro: null } : a)));
    await fetch(`/api/avulsos/${id}/refazer`, { method: "POST" }).catch(() => {});
    router.refresh();
  }

  async function apagar(id: string) {
    const i = visiveis.findIndex((a) => a.id === id);
    const vizinho = visiveis[i + 1] ?? visiveis[i - 1] ?? null;
    setLocais((l) => l.filter((a) => a.id !== id));
    setEscolhido(vizinho?.id ?? null);
    await fetch(`/api/avulsos/${id}`, { method: "DELETE" }).catch(() => {});
    router.refresh();
  }

  async function criarCategoria(nome: string) {
    const r = await fetch("/api/avulsos/categorias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    }).catch(() => null);
    if (!r?.ok) return null;
    const c = (await r.json()) as CategoriaArtigo;
    router.refresh();
    return c.id;
  }

  function abrir(id: string) {
    router.push(`/artigos/${id}`);
  }

  /* ---------------- arrastar para mudar a ordem ---------------- */

  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<{ id: string; lado: Lado } | null>(null);
  const [abaAlvo, setAbaAlvo] = useState<string | null>(null);
  /// Cartão movido pelo teclado: pode mudar de coluna (e ser recriado), então
  /// o foco volta para ele depois.
  const focarDepois = useRef<string | null>(null);

  useEffect(() => {
    const id = focarDepois.current;
    if (!id) return;
    focarDepois.current = null;
    document.querySelector<HTMLElement>(`[data-artigo="${id}"]`)?.focus();
  }, [colunas]);

  async function mover(id: string, ordem: number) {
    setLocais((l) => l.map((a) => (a.id === id ? { ...a, ordem } : a)));
    await fetch(`/api/avulsos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ordem }),
    }).catch(() => {});
    router.refresh();
  }

  /// Entre dois vizinhos, a média; na ponta, um passo além.
  const entre = (antes?: ArtigoMesa, depois?: ArtigoMesa) =>
    antes && depois
      ? (antes.ordem + depois.ordem) / 2
      : antes
        ? antes.ordem + 1
        : depois
          ? depois.ordem - 1
          : 0;

  function terminar() {
    setArrastando(null);
    setAlvo(null);
    setAbaAlvo(null);
  }

  function soltar() {
    const id = arrastando;
    const destino = alvo;
    terminar();
    if (!id || !destino || destino.id === id) return;
    const lista = visiveis.filter((a) => a.id !== id);
    const i = lista.findIndex((a) => a.id === destino.id);
    if (i < 0) return;
    mover(
      id,
      destino.lado === "antes" ? entre(lista[i - 1], lista[i]) : entre(lista[i], lista[i + 1]),
    );
  }

  /// Alt + ← / → no cartão em foco: a mesma coisa que arrastar.
  function moverPeloTeclado(id: string, passo: -1 | 1) {
    const i = visiveis.findIndex((a) => a.id === id);
    const vizinho = visiveis[i + passo];
    if (i < 0 || !vizinho) return;
    const alem = visiveis[i + passo * 2];
    focarDepois.current = id;
    mover(id, alem ? (vizinho.ordem + alem.ordem) / 2 : vizinho.ordem + passo);
  }

  const categoriaAtiva = categorias.find((c) => c.id === categoria);

  return (
    <div className="flex items-start">
      <main className="margem min-h-[calc(100dvh-4rem)] min-w-0 flex-1 pt-5 pr-4 pb-24 pl-9 sm:py-6 sm:pr-8 sm:pl-12">
        <div className="entrada">
          <h1 className="sr-only">Artigos</h1>
          <p aria-hidden="true" className="t-mao mb-3 text-[26px]">
            {buscando ? "o que achei ↓" : "pra ler com calma ↓"}
          </p>

          <div className="onda-baixo mb-7 flex flex-wrap items-center gap-x-6 gap-y-2 pb-4">
            {[
              { id: "", nome: "Todos" },
              ...categorias,
              ...(semCategoria > 0 && semCategoria < locais.length
                ? [{ id: "sem", nome: "Sem categoria" }]
                : []),
            ].map((c) => (
              <button
                key={c.id || "todos"}
                type="button"
                aria-pressed={categoria === c.id}
                onClick={() => setCategoria(c.id)}
                onDragOver={(e) => {
                  if (!arrastando || !c.id) return;
                  e.preventDefault();
                  setAlvo(null);
                  setAbaAlvo(c.id);
                }}
                onDragLeave={() => setAbaAlvo((atual) => (atual === c.id ? null : atual))}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = arrastando;
                  terminar();
                  if (id && c.id) alterar(id, { categoriaId: c.id === "sem" ? null : c.id });
                }}
                className={`rounded-sm text-[13px] transition-colors ${
                  categoria === c.id ? "marca-texto font-semibold text-tinta" : "text-tinta-2 hover:text-tinta"
                } ${
                  // Arrastando: as categorias viram lugares de soltar.
                  arrastando && c.id
                    ? abaAlvo === c.id
                      ? "bg-acento-fundo text-acento-forte outline-2 outline-offset-4 outline-acento"
                      : "outline-1 outline-offset-4 outline-fio-forte outline-dashed"
                    : ""
                }`}
              >
                {c.nome}
                <span className="ml-1 text-[11px] font-medium text-tinta-2 tabular-nums">
                  {contagem(c.id)}
                </span>
              </button>
            ))}

            {categoriaAtiva && (
              <MenuCategoria
                key={categoriaAtiva.id}
                categoria={categoriaAtiva}
                aoApagar={() => setCategoria("")}
              />
            )}
            <NovaCategoria criar={criarCategoria} aoCriar={setCategoria} />

            <select
              value={situacao}
              onChange={(e) => setSituacao(e.target.value as Situacao)}
              aria-label="Mostrar"
              className="ml-auto h-7 rounded-md border border-fio-forte bg-transparent px-2 text-[12px] text-tinta-2 outline-none hover:bg-barra focus-visible:border-acento"
            >
              {SITUACOES.map(([v, rotulo]) => (
                <option key={v} value={v}>
                  {rotulo}
                </option>
              ))}
            </select>
          </div>

          <div ref={grade}>
            {visiveis.length === 0 ? (
              <p className="t-mao py-20 text-center text-[24px] text-tinta-2">
                {buscando ? "não achei nada com isso…" : "nada por aqui com esse filtro…"}
              </p>
            ) : (
              <div
                key={`${categoria}|${situacao}`}
                className="surgir flex items-start"
                style={{ gap: VAO }}
                // Soltar no vão entre cartões vale o último risco mostrado.
                onDragOver={(e) => {
                  if (arrastando) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  soltar();
                }}
              >
                {colunas.map((coluna, i) => (
                  <ul key={i} className="flex min-w-0 flex-1 flex-col" style={{ gap: VAO }}>
                    {coluna.map((a) => (
                      <CartaoArtigo
                        key={a.id}
                        artigo={a}
                        categoria={categorias.find((c) => c.id === a.categoriaId)}
                        selecionado={a.id === emFoco?.id}
                        andamento={andamento[a.id]}
                        aoSelecionar={() => setEscolhido(a.id)}
                        aoAbrir={() => abrir(a.id)}
                        aoRefazer={() => refazer(a.id)}
                        aoApagar={() => apagar(a.id)}
                        arrasto={
                          buscando
                            ? undefined
                            : {
                                arrastando: arrastando === a.id,
                                marcador:
                                  alvo?.id === a.id && arrastando !== a.id ? alvo.lado : null,
                                aoIniciar: () => setArrastando(a.id),
                                aoPassar: (lado) => {
                                  setAbaAlvo(null);
                                  setAlvo((atual) =>
                                    atual?.id === a.id && atual.lado === lado
                                      ? atual
                                      : { id: a.id, lado },
                                  );
                                },
                                aoSoltar: soltar,
                                aoTerminar: terminar,
                                aoMover: (passo) => moverPeloTeclado(a.id, passo),
                              }
                        }
                      />
                    ))}
                  </ul>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <aside
        aria-label="Artigo em foco"
        className="ficha sticky top-16 hidden h-[calc(100dvh-4rem)] w-80 shrink-0 overflow-y-auto border-l-[1.5px] border-dashed border-fio-forte/60 lg:block"
      >
        {emFoco ? (
          <FichaArtigo
            key={emFoco.id}
            artigo={emFoco}
            categorias={categorias}
            palavrasGerando={andamento[emFoco.id]?.palavras}
            alterar={(m) => alterar(emFoco.id, m)}
            aoRefazer={() => refazer(emFoco.id)}
            aoApagar={() => apagar(emFoco.id)}
            aoCriarCategoria={criarCategoria}
          />
        ) : (
          <p className="t-mao p-6 text-[22px] text-tinta-2">escolhe um artigo aí ←</p>
        )}
      </aside>
    </div>
  );
}

/// "+" depois das categorias: cria uma na hora, com o nome escrito ali mesmo.
function NovaCategoria({
  criar,
  aoCriar,
}: {
  criar: (nome: string) => Promise<string | null>;
  aoCriar: (id: string) => void;
}) {
  const [nome, setNome] = useState<string | null>(null);
  if (nome === null) {
    return (
      <button
        type="button"
        onClick={() => setNome("")}
        title="Nova categoria"
        aria-label="Nova categoria"
        className="flex size-6 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
      >
        <Plus className="size-3.5" aria-hidden="true" />
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const limpo = nome.trim();
        setNome(null);
        if (!limpo) return;
        const id = await criar(limpo);
        if (id) aoCriar(id);
      }}
    >
      <input
        autoFocus
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        onBlur={() => !nome.trim() && setNome(null)}
        onKeyDown={(e) => e.key === "Escape" && setNome(null)}
        placeholder="nova categoria"
        maxLength={40}
        aria-label="Nome da nova categoria"
        className="h-7 w-36 rounded-md border border-acento bg-papel-cartao px-2 text-[12.5px] text-tinta outline-none"
      />
    </form>
  );
}

/// Renomear ou apagar a categoria escolhida. Apagar devolve os artigos
/// para "sem categoria".
function MenuCategoria({
  categoria,
  aoApagar,
}: {
  categoria: CategoriaArtigo;
  aoApagar: () => void;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) {
        setAberto(false);
        setConfirmando(false);
      }
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  if (nome !== null) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const limpo = nome.trim();
          setNome(null);
          if (!limpo || limpo === categoria.nome) return;
          await fetch(`/api/avulsos/categorias/${categoria.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nome: limpo }),
          }).catch(() => {});
          router.refresh();
        }}
      >
        <input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={() => setNome(null)}
          onKeyDown={(e) => e.key === "Escape" && setNome(null)}
          maxLength={40}
          aria-label="Novo nome da categoria"
          className="h-7 w-36 rounded-md border border-acento bg-papel-cartao px-2 text-[12.5px] text-tinta outline-none"
        />
      </form>
    );
  }

  return (
    <div ref={caixa} className="relative -ml-4">
      <button
        type="button"
        aria-label={`Opções da categoria ${categoria.nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex size-6 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
      >
        <Ellipsis className="size-3.5" aria-hidden="true" />
      </button>
      {aberto && (
        <div role="menu" className="menu-flutuante absolute top-full left-0 z-40 mt-1 w-52">
          <button
            type="button"
            role="menuitem"
            className="item-menu"
            onClick={() => {
              setAberto(false);
              setNome(categoria.nome);
            }}
          >
            Renomear
          </button>
          <button
            type="button"
            role="menuitem"
            className={`item-menu ${confirmando ? "bg-perigo-fundo font-semibold text-perigo" : "text-perigo"}`}
            onClick={async () => {
              if (!confirmando) return setConfirmando(true);
              await fetch(`/api/avulsos/categorias/${categoria.id}`, { method: "DELETE" }).catch(
                () => {},
              );
              setAberto(false);
              aoApagar();
              router.refresh();
            }}
          >
            {confirmando ? "Clique de novo para apagar" : "Apagar categoria"}
          </button>
        </div>
      )}
    </div>
  );
}
