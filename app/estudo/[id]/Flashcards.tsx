"use client";

import { Layers, Pause, PenLine, Play, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ESTADO,
  intervalo,
  LIMITE_SANGUESSUGA,
  NOVOS_POR_DIA,
  type Cartao,
} from "@/lib/flashcards";
import { PedidoIA, type Fonte, type Livro } from "./Estudo";
import { EditorCartao, FrenteCurta } from "./EditorCartao";
import Revisao from "./Revisao";

type Baralho = {
  cartoes: Cartao[];
  hoje: { novos: number; aprendendo: number; revisar: number };
  feitosHoje: { novos: number; revisoes: number };
  proxima: string | null;
};

type Filtro = "" | "novos" | "aprendendo" | "revisao" | "suspensos";

type Props = {
  livro: Livro;
  capitulos: string[];
  temGrifos: boolean;
  pedir: (tipo: "flashcards", fonte: Fonte, foco: string) => Promise<void>;
  ocupado: boolean;
  /// Muda quando uma geração de cartões termina: hora de buscar de novo.
  versao: number;
  aoMudar: () => void;
};

/// Os flashcards do livro, revisados como no Anki (FSRS-6). À esquerda, pedir
/// cartões à IA ou escrever um; à direita, o que é pra hoje e o baralho.
export default function Flashcards(p: Props) {
  const [baralho, setBaralho] = useState<Baralho | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [escrevendo, setEscrevendo] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("");
  const [busca, setBusca] = useState("");

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/livros/${p.livro.id}/flashcards`).catch(() => null);
    if (r?.ok) setBaralho(await r.json());
  }, [p.livro.id]);

  useEffect(() => {
    // Busca ao abrir a aba e sempre que uma geração termina.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar();
  }, [carregar, p.versao]);

  const agora = useMemo(() => new Date(), [baralho]); // eslint-disable-line react-hooks/exhaustive-deps

  const cartoes = baralho?.cartoes ?? [];
  const contagem = {
    "": cartoes.length,
    novos: cartoes.filter((c) => !c.suspenso && c.state === ESTADO.novo).length,
    aprendendo: cartoes.filter(
      (c) => !c.suspenso && (c.state === ESTADO.aprendendo || c.state === ESTADO.reaprendendo),
    ).length,
    revisao: cartoes.filter((c) => !c.suspenso && c.state === ESTADO.revisao).length,
    suspensos: cartoes.filter((c) => c.suspenso).length,
  };
  const q = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = cartoes.filter((c) => {
    if (filtro === "suspensos" ? !c.suspenso : filtro && c.suspenso) return false;
    if (filtro === "novos" && c.state !== ESTADO.novo) return false;
    if (filtro === "aprendendo" && c.state !== ESTADO.aprendendo && c.state !== ESTADO.reaprendendo)
      return false;
    if (filtro === "revisao" && c.state !== ESTADO.revisao) return false;
    return !q || `${c.frente} ${c.verso} ${c.extra ?? ""}`.toLocaleLowerCase("pt-BR").includes(q);
  });

  async function mudar(id: string, dados: Record<string, unknown>) {
    const r = await fetch(`/api/flashcards/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    }).catch(() => null);
    if (!r?.ok) return (await r?.json().catch(() => null))?.erro ?? "Não salvou.";
    await carregar();
    return null;
  }

  async function apagar(id: string) {
    setBaralho((b) => (b ? { ...b, cartoes: b.cartoes.filter((c) => c.id !== id) } : b));
    await fetch(`/api/flashcards/${id}`, { method: "DELETE" }).catch(() => {});
    await carregar();
    p.aoMudar();
  }

  const hoje = baralho?.hoje ?? { novos: 0, aprendendo: 0, revisar: 0 };
  const totalHoje = hoje.novos + hoje.aprendendo + hoje.revisar;

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="space-y-4">
        <PedidoIA
          livro={p.livro}
          capitulos={p.capitulos}
          temGrifos={p.temGrifos}
          rotulo="novos flashcards"
          acao="Gerar cartões"
          ocupado={p.ocupado}
          focoPlaceholder="no que focar (opcional)"
          aoPedir={(fonte, foco) => p.pedir("flashcards", fonte, foco)}
        />
        {escrevendo ? (
          <NovoCartao
            livroId={p.livro.id}
            aoFechar={() => setEscrevendo(false)}
            aoCriar={async () => {
              await carregar();
              p.aoMudar();
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEscrevendo(true)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full border-[1.5px] border-fio-forte text-[13px] font-semibold text-tinta hover:border-acento hover:text-acento-forte"
          >
            <Plus className="size-4" aria-hidden="true" /> Escrever um cartão
          </button>
        )}
      </div>

      <div className="min-w-0 space-y-5">
        {/* O que é pra hoje, com as três cores do Anki: novos em azul,
            aprendendo em vermelho, revisão em verde. */}
        <section className="ficha rounded-xl border border-fio px-6 pt-1 pb-6" aria-label="Pra hoje">
          <p className="t-mao h-10 text-[21px] leading-10 text-margem-tinta">pra hoje</p>
          {!baralho ? (
            <p className="t-meta mt-6 text-tinta-2">abrindo o baralho…</p>
          ) : cartoes.length === 0 ? (
            <div className="mt-6 flex items-start gap-4">
              <Layers className="mt-1 size-8 shrink-0 text-tinta-3" aria-hidden="true" />
              <p className="t-corpo max-w-md text-tinta-2">
                Ainda não tem cartão. Peça à IA os de um capítulo (ela faz perguntas curtas, uma
                ideia por cartão) ou escreva os seus. Depois é só revisar um pouco por dia.
              </p>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
              <dl className="flex gap-7">
                {(
                  [
                    ["novos", hoje.novos, "text-acento"],
                    ["aprendendo", hoje.aprendendo, "text-margem-tinta"],
                    ["revisar", hoje.revisar, "text-verde"],
                  ] as const
                ).map(([rotulo, n, cor]) => (
                  <div key={rotulo}>
                    <dd className={`text-[26px] leading-none font-extrabold tabular-nums ${cor}`}>{n}</dd>
                    <dt className="t-meta mt-1.5 text-tinta-2">{rotulo}</dt>
                  </div>
                ))}
              </dl>
              <div className="ml-auto flex flex-col items-end gap-1.5">
                {totalHoje > 0 ? (
                  <button
                    type="button"
                    onClick={() => setRevisando(true)}
                    className="flex h-11 items-center gap-2 rounded-full bg-acento px-6 text-[14px] font-semibold text-white hover:bg-acento-forte"
                  >
                    <Play className="size-4" aria-hidden="true" /> Estudar agora
                  </button>
                ) : (
                  <p className="t-mao text-[22px] text-verde">tudo em dia ✓</p>
                )}
                <p className="t-meta text-tinta-2">
                  {totalHoje === 0 && baralho.proxima
                    ? `próxima revisão em ${intervalo(agora, new Date(baralho.proxima))}`
                    : `até ${NOVOS_POR_DIA} novos por dia · lembrar 90% (FSRS-6)`}
                </p>
              </div>
            </div>
          )}
        </section>

        {cartoes.length > 0 && (
          <section aria-label="Baralho">
            <div className="onda-baixo mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 pb-3">
              {(
                [
                  ["", "Todos"],
                  ["novos", "Novos"],
                  ["aprendendo", "Aprendendo"],
                  ["revisao", "Em revisão"],
                  ["suspensos", "Suspensos"],
                ] as const
              ).map(([valor, rotulo]) => (
                <button
                  key={valor || "todos"}
                  type="button"
                  aria-pressed={filtro === valor}
                  onClick={() => setFiltro(valor)}
                  className={`text-[13px] ${
                    filtro === valor ? "marca-texto font-semibold text-tinta" : "text-tinta-2 hover:text-tinta"
                  }`}
                >
                  {rotulo}
                  <span className="ml-1 text-[11px] text-tinta-2 tabular-nums">{contagem[valor]}</span>
                </button>
              ))}
              <label className="ml-auto flex h-8 items-center gap-2 rounded-lg bg-barra px-2.5 text-tinta-2">
                <Search className="size-3.5 shrink-0" aria-hidden="true" />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="buscar nos cartões"
                  aria-label="Buscar nos cartões"
                  className="w-44 bg-transparent text-[12.5px] text-tinta outline-none placeholder:text-tinta-2"
                />
              </label>
            </div>

            {visiveis.length === 0 ? (
              <p className="t-mao py-10 text-center text-[22px] text-tinta-2">nenhum cartão aqui…</p>
            ) : (
              <ul className="divide-y divide-fio rounded-xl border border-fio bg-papel-cartao">
                {visiveis.map((c) => (
                  <LinhaCartao
                    key={c.id}
                    cartao={c}
                    agora={agora}
                    livroId={p.livro.id}
                    mudar={(d) => mudar(c.id, d)}
                    apagar={() => apagar(c.id)}
                  />
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {revisando && (
        <Revisao
          livro={p.livro}
          aoSair={() => {
            setRevisando(false);
            carregar();
            p.aoMudar();
          }}
        />
      )}
    </div>
  );
}

function situacao(c: Cartao, agora: Date) {
  if (c.suspenso) return "suspenso";
  if (c.state === ESTADO.novo) return "novo";
  const due = new Date(c.due);
  if (due <= agora) return c.state === ESTADO.revisao ? "pra revisar" : "aprendendo";
  return `volta em ${intervalo(agora, due)}`;
}

function LinhaCartao({
  cartao: c,
  agora,
  livroId,
  mudar,
  apagar,
}: {
  cartao: Cartao;
  agora: Date;
  livroId: string;
  mudar: (dados: Record<string, unknown>) => Promise<string | null>;
  apagar: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const icone =
    "flex size-7 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta";

  if (editando) {
    return (
      <li className="p-4">
        <EditorCartao
          inicial={c}
          aoCancelar={() => setEditando(false)}
          aoSalvar={async (d) => {
            const erro = await mudar(d);
            if (!erro) setEditando(false);
            return erro;
          }}
        />
      </li>
    );
  }

  return (
    <li className={`group flex gap-3 px-4 py-3 ${c.suspenso ? "opacity-55" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] leading-snug font-semibold text-tinta">
          <FrenteCurta cartao={c} />
        </p>
        {c.tipo === "basica" && (
          <p className="mt-1 text-[13px] leading-snug text-tinta-2">{c.verso}</p>
        )}
        <p className="t-meta mt-1.5 flex flex-wrap gap-x-2 text-tinta-2">
          <span
            className={
              c.state === ESTADO.novo
                ? "text-acento"
                : c.state === ESTADO.revisao
                  ? "text-verde"
                  : "text-margem-tinta"
            }
          >
            {situacao(c, agora)}
          </span>
          {c.reps > 0 && <span>· {c.reps} {c.reps === 1 ? "revisão" : "revisões"}</span>}
          {c.lapses >= LIMITE_SANGUESSUGA && (
            <span className="text-perigo">· errado {c.lapses} vezes — vale reescrever</span>
          )}
          {c.pagina && (
            <a
              href={`/ler/${livroId}?p=${c.pagina}`}
              className="hover:text-acento hover:underline"
            >
              · p. {c.pagina}
            </a>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-start gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
        <button type="button" onClick={() => setEditando(true)} aria-label="Editar" title="Editar" className={icone}>
          <PenLine className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => mudar({ suspenso: !c.suspenso })}
          aria-label={c.suspenso ? "Voltar a revisar" : "Suspender"}
          title={c.suspenso ? "Voltar a revisar" : "Suspender (não aparece na revisão)"}
          className={icone}
        >
          {c.suspenso ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
        </button>
        {c.reps > 0 && (
          <button
            type="button"
            onClick={() => mudar({ esquecer: true })}
            aria-label="Recomeçar do zero"
            title="Recomeçar do zero (volta a ser novo)"
            className={icone}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => (confirmando ? apagar() : setConfirmando(true))}
          onBlur={() => setConfirmando(false)}
          aria-label={confirmando ? "Clique de novo para apagar" : "Apagar"}
          title={confirmando ? "Clique de novo para apagar" : "Apagar"}
          className={`${icone} ${confirmando ? "bg-perigo-fundo text-perigo" : "hover:text-perigo"}`}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function NovoCartao({
  livroId,
  aoFechar,
  aoCriar,
}: {
  livroId: string;
  aoFechar: () => void;
  aoCriar: () => Promise<void>;
}) {
  const [chave, setChave] = useState(0);
  return (
    <div className="rounded-[10px] border-[1.5px] border-dashed border-fio-forte/60 bg-papel-cartao p-4">
      <p className="t-mao mb-2 text-[21px]">cartão novo</p>
      <EditorCartao
        key={chave}
        comTipo
        inicial={{ tipo: "basica", frente: "", verso: "", extra: null }}
        aoCancelar={aoFechar}
        aoSalvar={async (d) => {
          const r = await fetch(`/api/livros/${livroId}/flashcards`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(d),
          }).catch(() => null);
          if (!r?.ok) return (await r?.json().catch(() => null))?.erro ?? "Não salvou.";
          await aoCriar();
          // Em branco de novo, para o próximo.
          setChave((k) => k + 1);
          return null;
        }}
      />
    </div>
  );
}
