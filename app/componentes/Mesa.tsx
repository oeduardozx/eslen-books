"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import BarraFiltros from "./BarraFiltros";
import CapaNaGrade, { type Lado } from "./CapaNaGrade";
import PainelLivro from "./PainelLivro";
import SecaoCategoria, { NovaCategoria } from "./SecaoCategoria";
import type { LivroEditavel } from "./EditarLivro";

export type LivroMesa = LivroEditavel & {
  favorite: boolean;
  /// Número de tombo: a posição do livro na ordem de entrada no acervo.
  tombo: number;
  grifos: number;
  notas: number;
  /// "hoje", "há 3 dias"… — calculado no servidor.
  ultimaLeitura: string | null;
  /// Posição em "Minha ordem".
  ordem: number;
  categoriaId: string | null;
  /// PDF: o e-book feito dele, se já existe. E-book: o PDF de onde saiu.
  ebookId: string | null;
  fluidoDe: string | null;
};

export type Categoria = { id: string; nome: string; ordem: number };

/// Nome da seção do topo quando a pessoa ainda não deu um.
export const SEM_CATEGORIA = "sem categoria";

/// Onde a capa arrastada vai cair: antes ou depois de um livro, ou no fim de
/// uma seção (quando solta no espaço vazio dela).
type Alvo =
  | { tipo: "livro"; id: string; lado: Lado }
  | { tipo: "secao"; categoriaId: string | null };

/// A mesa: grade de capas à esquerda, o livro em foco aberto à direita.
///
/// Os livros sem categoria ficam no topo; embaixo, uma seção por categoria
/// criada pelo usuário, com título à mão e uma linha — categoria não é
/// filtro, é prateleira. Em "Minha ordem" e sem filtro, as capas se arrastam:
/// para a frente, para trás, ou para outra seção.
export default function Mesa({
  livros,
  chave,
  contagens,
  categorias,
  nomeSemCategoria,
  podeArrastar,
  inicial,
}: {
  livros: LivroMesa[];
  /// Muda quando o filtro muda; recria a grade para o desvanecer rodar.
  chave: string;
  /// Quantos livros cada aba de filtro tem, pelo valor dela na URL.
  contagens: Record<string, number>;
  categorias: Categoria[];
  /// Título da seção do topo, a dos livros sem categoria.
  nomeSemCategoria: string | null;
  podeArrastar: boolean;
  /// O livro que começa em foco: o último lido.
  inicial: string | null;
}) {
  const router = useRouter();
  const [escolhido, setEscolhido] = useState<string | null>(
    inicial ?? livros[0]?.id ?? null,
  );
  /// No celular não cabe o painel ao lado: a ficha do livro sobe por baixo,
  /// pelo "⋯" da capa.
  const [fichaCelular, setFichaCelular] = useState<string | null>(null);

  /// Livro removido há pouco: some da tela na hora, mas só é apagado de
  /// verdade depois de alguns segundos — o tempo do "Desfazer".
  const [removido, setRemovido] = useState<LivroMesa | null>(null);
  const pendente = useRef<{ id: string; espera: number } | null>(null);

  // Cópia local da lista, para a capa arrastada mudar de lugar na hora; a
  // lista do servidor, quando chega, substitui a cópia (sem o livro que está
  // esperando para ser apagado).
  const [origem, setOrigem] = useState(livros);
  const [locais, setLocais] = useState(livros);
  if (origem !== livros) {
    setOrigem(livros);
    setLocais(removido ? livros.filter((l) => l.id !== removido.id) : livros);
  }

  const apagarDeVez = useCallback(
    (id: string) => {
      // `keepalive`: vale mesmo se a página estiver sendo fechada.
      fetch(`/api/livros/${id}`, { method: "DELETE", keepalive: true })
        .then(() => router.refresh())
        .catch(() => {});
    },
    [router],
  );

  function remover(livro: LivroMesa) {
    // Um segundo "Remover" antes do tempo acabar confirma o anterior.
    if (pendente.current) {
      window.clearTimeout(pendente.current.espera);
      apagarDeVez(pendente.current.id);
    }
    setLocais((atuais) => atuais.filter((l) => l.id !== livro.id));
    setRemovido(livro);
    const espera = window.setTimeout(() => {
      pendente.current = null;
      setRemovido(null);
      apagarDeVez(livro.id);
    }, 6000);
    pendente.current = { id: livro.id, espera };
  }

  function desfazer() {
    if (!pendente.current || !removido) return;
    window.clearTimeout(pendente.current.espera);
    pendente.current = null;
    const devolvido = removido;
    // Volta no mesmo lugar da lista do servidor.
    setLocais((atuais) =>
      origem.filter((l) => l.id === devolvido.id || atuais.some((a) => a.id === l.id)),
    );
    setRemovido(null);
  }

  // Saindo da página (ou da biblioteca) com um livro esperando: apaga já.
  useEffect(() => {
    const aoSair = () => {
      if (!pendente.current) return;
      window.clearTimeout(pendente.current.espera);
      apagarDeVez(pendente.current.id);
      pendente.current = null;
    };
    window.addEventListener("pagehide", aoSair);
    return () => {
      window.removeEventListener("pagehide", aoSair);
      aoSair();
    };
  }, [apagarDeVez]);

  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<Alvo | null>(null);

  // Se o filtro tirou o escolhido da lista, o foco cai no primeiro que
  // sobrou. Derivado na renderização, sem efeito.
  const emFoco = locais.find((l) => l.id === escolhido) ?? locais[0] ?? null;

  const ordenados = podeArrastar
    ? [...locais].sort((a, b) => a.ordem - b.ordem)
    : locais;
  const daSecao = (categoriaId: string | null) =>
    ordenados.filter((l) => (l.categoriaId ?? null) === categoriaId);

  /// Muda posição e categoria de um livro: na tela na hora, no banco em
  /// seguida.
  async function mover(id: string, ordem: number, categoriaId: string | null) {
    setLocais((atuais) =>
      atuais.map((l) => (l.id === id ? { ...l, ordem, categoriaId } : l)),
    );
    await fetch(`/api/livros/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ordem, categoriaId }),
    }).catch(() => {});
    router.refresh();
  }

  function soltar() {
    const id = arrastando;
    const destino = alvo;
    setArrastando(null);
    setAlvo(null);
    if (!id || !destino) return;

    if (destino.tipo === "secao") {
      const vizinhos = daSecao(destino.categoriaId).filter((l) => l.id !== id);
      const ultimo = vizinhos[vizinhos.length - 1];
      const maior = Math.max(0, ...locais.map((l) => l.ordem));
      mover(id, ultimo ? ultimo.ordem + 1 : maior + 1, destino.categoriaId);
      return;
    }

    if (destino.id === id) return;
    const referencia = locais.find((l) => l.id === destino.id);
    if (!referencia) return;
    const categoriaId = referencia.categoriaId ?? null;
    const lista = daSecao(categoriaId).filter((l) => l.id !== id);
    const i = lista.findIndex((l) => l.id === destino.id);
    const antes = destino.lado === "antes" ? lista[i - 1] : lista[i];
    const depois = destino.lado === "antes" ? lista[i] : lista[i + 1];
    // Entre dois vizinhos, a média; na ponta, um passo além.
    const ordem =
      antes && depois
        ? (antes.ordem + depois.ordem) / 2
        : antes
          ? antes.ordem + 1
          : depois
            ? depois.ordem - 1
            : 0;
    mover(id, ordem, categoriaId);
  }

  /// Alt + ← / → na capa em foco: a mesma coisa que arrastar, pelo teclado.
  function moverPeloTeclado(id: string, passo: -1 | 1) {
    const livro = locais.find((l) => l.id === id);
    if (!livro) return;
    const lista = daSecao(livro.categoriaId ?? null);
    const i = lista.findIndex((l) => l.id === id);
    const vizinho = lista[i + passo];
    if (!vizinho) return;
    const alem = lista[i + passo * 2];
    const ordem = alem ? (vizinho.ordem + alem.ordem) / 2 : vizinho.ordem + passo;
    mover(id, ordem, livro.categoriaId ?? null);
  }

  function grade(lista: LivroMesa[], categoriaId: string | null) {
    const alvoDaSecao =
      alvo?.tipo === "secao" && alvo.categoriaId === categoriaId;
    return (
      <ul
        key={`${chave}-${categoriaId ?? "topo"}`}
        onDragOver={(e) => {
          if (!arrastando) return;
          e.preventDefault();
          // Espaço vazio da seção (não em cima de uma capa): vai pro fim.
          if (e.target === e.currentTarget) {
            setAlvo({ tipo: "secao", categoriaId });
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          soltar();
        }}
        className={`surgir grid min-h-12 grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-4 gap-y-8 rounded-xl transition-colors sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:gap-x-7 sm:gap-y-10 ${
          alvoDaSecao ? "bg-acento-fundo/60" : ""
        }`}
      >
        {lista.map((livro) => (
          <CapaNaGrade
            key={livro.id}
            livro={livro}
            selecionado={livro.id === emFoco?.id}
            aoSelecionar={() => setEscolhido(livro.id)}
            aoFicha={() => setFichaCelular(livro.id)}
            arrasto={
              podeArrastar
                ? {
                    arrastando: arrastando === livro.id,
                    marcador:
                      alvo?.tipo === "livro" &&
                      alvo.id === livro.id &&
                      arrastando !== livro.id
                        ? alvo.lado
                        : null,
                    aoIniciar: () => setArrastando(livro.id),
                    aoPassar: (lado) =>
                      setAlvo((atual) =>
                        atual?.tipo === "livro" &&
                        atual.id === livro.id &&
                        atual.lado === lado
                          ? atual
                          : { tipo: "livro", id: livro.id, lado },
                      ),
                    aoSoltar: soltar,
                    aoTerminar: () => {
                      setArrastando(null);
                      setAlvo(null);
                    },
                    aoMover: (passo) => moverPeloTeclado(livro.id, passo),
                  }
                : undefined
            }
          />
        ))}
      </ul>
    );
  }

  const semCategoria = daSecao(null);

  return (
    <div className="flex items-start">
      {/* A margem vermelha passa a 18px da borda; o conteúdo começa depois
          dela, como se escreve num caderno. */}
      <main className="margem min-h-[calc(100dvh-4rem)] min-w-0 flex-1 pt-5 pr-4 pb-24 pl-9 sm:py-6 sm:pr-8 sm:pl-12">
        <div className="entrada">
          <h1 className="sr-only">Biblioteca</h1>

          <p aria-hidden="true" className="t-mao mb-3 text-[26px]">
            meus livros ↓
          </p>

          <BarraFiltros contagens={contagens} />

          {locais.length === 0 ? (
            <p className="t-mao py-20 text-center text-[24px] text-tinta-2">
              nada por aqui com esse filtro…
            </p>
          ) : (
            // Sem categoria, no topo. Só some de vez se não sobrar nenhum
            // livro fora de categoria — e aparece como área de soltar
            // enquanto se arrasta, para tirar um livro da categoria.
            (semCategoria.length > 0 || arrastando) && (
              <SecaoCategoria
                fixa
                categoria={{ id: "topo", nome: nomeSemCategoria ?? SEM_CATEGORIA, ordem: 0 }}
                quantidade={semCategoria.length}
              >
                {grade(semCategoria, null)}
              </SecaoCategoria>
            )
          )}

          {categorias.map((c, i) => {
            const lista = daSecao(c.id);
            // Com filtro, busca ou outra ordenação, seção sem nenhum livro
            // que passe some; na biblioteca inteira, a seção vazia fica,
            // para receber capas.
            if (lista.length === 0 && !podeArrastar) return null;
            return (
              <SecaoCategoria
                key={c.id}
                categoria={c}
                quantidade={lista.length}
                anterior={categorias[i - 1] ?? null}
                seguinte={categorias[i + 1] ?? null}
              >
                {lista.length === 0 && !arrastando ? (
                  <p className="rounded-xl border-[1.5px] border-dashed border-fio-forte/50 px-4 py-5 text-center text-[13px] text-tinta-2">
                    Arraste capas para cá — ou escolha a categoria em
                    &ldquo;Editar&rdquo;, no painel do livro.
                  </p>
                ) : (
                  grade(lista, c.id)
                )}
              </SecaoCategoria>
            );
          })}

          {podeArrastar && <NovaCategoria />}
        </div>

        {/* O "Desfazer" do Remover: um aviso discreto embaixo, que some
            sozinho — sem janela para confirmar. */}
        {removido && (
          <div
            role="status"
            className="surgir fixed bottom-20 left-1/2 z-40 sm:bottom-6 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#1f2430] py-1 pr-1 pl-4 text-[13px] text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.5)]"
          >
            <span className="max-w-72 truncate">
              &ldquo;{removido.title}&rdquo; removido
            </span>
            <button
              type="button"
              onClick={desfazer}
              className="ml-2 rounded-full px-3 py-1.5 font-semibold text-[#9db8ff] hover:bg-white/10"
            >
              Desfazer
            </button>
          </div>
        )}
      </main>

      {/* Fixo abaixo da barra do topo (h-16) e com rolagem própria: numa
          biblioteca longa, o livro em foco não pode sumir quando a grade
          rola. Abaixo de `lg` não cabe — ali clicar na capa abre o livro. */}
      <aside
        aria-label="Livro em foco"
        className="ficha sticky top-16 hidden h-[calc(100dvh-4rem)] w-80 shrink-0 overflow-y-auto border-l-[1.5px] border-dashed border-fio-forte/60 lg:block"
      >
        {emFoco ? (
          <PainelLivro
            key={emFoco.id}
            livro={emFoco}
            categorias={categorias}
            nomeSemCategoria={nomeSemCategoria ?? SEM_CATEGORIA}
            aoRemover={remover}
          />
        ) : (
          <p className="t-mao p-6 text-[22px] text-tinta-2">
            escolhe um livro aí ←
          </p>
        )}
      </aside>

      {(() => {
        const livro = locais.find((l) => l.id === fichaCelular);
        if (!livro) return null;
        return (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label={livro.title}>
            <button
              type="button"
              aria-label="Fechar a ficha"
              onClick={() => setFichaCelular(null)}
              className="absolute inset-0 bg-[rgb(31_36_48/0.45)]"
            />
            <div className="ficha subir absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-2xl pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_32px_-12px_rgb(0_0_0/0.4)]">
              <span aria-hidden="true" className="mx-auto mt-2 block h-1 w-10 rounded-full bg-fio-forte/50" />
              <PainelLivro
                key={livro.id}
                livro={livro}
                categorias={categorias}
                nomeSemCategoria={nomeSemCategoria ?? SEM_CATEGORIA}
                aoRemover={(l) => {
                  setFichaCelular(null);
                  remover(l);
                }}
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
