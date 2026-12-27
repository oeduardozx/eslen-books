"use client";

import { Check, CircleHelp, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { PedidoIA, type Dados, type Fonte, type Livro } from "./Estudo";

type Props = {
  livro: Livro;
  capitulos: string[];
  temGrifos: boolean;
  pedir: (tipo: "perguntas", fonte: Fonte, foco: string) => Promise<void>;
  ocupado: boolean;
  questionarios: Dados["questionarios"];
  aberto: string | null;
  abrir: (id: string | null) => void;
  aoMudar: () => Promise<void>;
};

type Pergunta =
  | {
      tipo: "multipla";
      enunciado: string;
      opcoes: string[];
      correta: number;
      explicacao: string;
      pagina?: number | null;
    }
  | { tipo: "aberta"; enunciado: string; resposta: string; pagina?: number | null };

type Nota = "certo" | "quase" | "errado";
type Resposta = { resposta: number | string | null; nota?: Nota | null; comentario?: string | null };

type Questionario = {
  id: string;
  titulo: string;
  perguntas: Pergunta[];
  respostas: Resposta[];
};

/// Sobre o post-it azul: verde 4,9:1, âmbar 5,4:1, vermelho 5,6:1.
const COR_NOTA: Record<Nota, string> = {
  certo: "text-verde",
  quase: "text-[#735a18] dark:text-[#f0c94a]",
  errado: "text-[#9c2f29] dark:text-perigo",
};

/// Perguntas para ver se entendeu de verdade: uma por vez, com a resposta
/// comentada na hora. As abertas a IA corrige.
export default function Perguntas(p: Props) {
  const selecionado =
    p.questionarios.find((q) => q.id === p.aberto) ?? p.questionarios[0] ?? null;
  const [q, setQ] = useState<Questionario | null>(null);
  const [indice, setIndice] = useState(0);
  const [rascunho, setRascunho] = useState("");
  const [corrigindo, setCorrigindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const idSelecionado = selecionado?.id;
  useEffect(() => {
    if (!idSelecionado) return;
    let vivo = true;
    fetch(`/api/questionarios/${idSelecionado}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((dados: Questionario | null) => {
        if (!vivo || !dados) return;
        setQ(dados);
        // Continua de onde parou: a primeira sem resposta.
        const pendente = dados.perguntas.findIndex((_, i) => !dados.respostas[i]?.nota);
        setIndice(pendente === -1 ? dados.perguntas.length : pendente);
        setRascunho("");
        setErro(null);
      });
    return () => {
      vivo = false;
    };
  }, [idSelecionado]);

  async function guardar(respostas: Resposta[], perguntas: Pergunta[]) {
    const terminou = perguntas.every((_, i) => respostas[i]?.nota);
    const acertos = respostas.filter((r) => r?.nota === "certo").length;
    await fetch(`/api/questionarios/${q!.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ respostas, acertos: terminou ? acertos : null }),
    }).catch(() => {});
    if (terminou) p.aoMudar();
  }

  function responder(r: Resposta) {
    if (!q) return;
    const respostas = [...q.respostas];
    respostas[indice] = r;
    setQ({ ...q, respostas });
    guardar(respostas, q.perguntas);
  }

  async function corrigir() {
    if (!q || !rascunho.trim()) {
      setErro("Escreva uma resposta primeiro.");
      return;
    }
    setErro(null);
    setCorrigindo(true);
    const r = await fetch(`/api/questionarios/${q.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ indice, resposta: rascunho.trim() }),
    }).catch(() => null);
    const json = r ? await r.json().catch(() => ({})) : {};
    setCorrigindo(false);
    if (!r?.ok) {
      setErro(json.erro ?? "Não deu para corrigir agora.");
      return;
    }
    responder({ resposta: rascunho.trim(), nota: json.nota, comentario: json.comentario });
  }

  async function refazer() {
    if (!q) return;
    setQ({ ...q, respostas: [] });
    setIndice(0);
    setRascunho("");
    await fetch(`/api/questionarios/${q.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ respostas: [], acertos: null }),
    });
    p.aoMudar();
  }

  async function apagar() {
    if (!q) return;
    await fetch(`/api/questionarios/${q.id}`, { method: "DELETE" });
    setQ(null);
    p.abrir(null);
    await p.aoMudar();
  }

  const aberto = q && selecionado && q.id === selecionado.id ? q : null;
  const pergunta = aberto?.perguntas[indice];
  const resposta = aberto?.respostas[indice];

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="space-y-4">
        <PedidoIA
          livro={p.livro}
          capitulos={p.capitulos}
          temGrifos={p.temGrifos}
          rotulo="novas perguntas"
          acao="Gerar perguntas"
          ocupado={p.ocupado}
          focoPlaceholder="no que focar (opcional)"
          aoPedir={(fonte, foco) => p.pedir("perguntas", fonte, foco)}
        />
        <ul className="space-y-1">
          {p.questionarios.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => p.abrir(item.id)}
                aria-current={selecionado?.id === item.id ? "true" : undefined}
                className={`w-full rounded-lg px-3 py-2 text-left text-[13px] ${
                  selecionado?.id === item.id
                    ? "bg-acento-fundo font-semibold text-acento-forte"
                    : "text-tinta hover:bg-barra"
                }`}
              >
                <span className="line-clamp-2">{item.titulo}</span>
                <span className="mt-0.5 block text-[11px] font-normal text-tinta-2">
                  {item.acertos === null
                    ? `${item.total} perguntas`
                    : `acertou ${item.acertos} de ${item.total}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-w-0">
        {!selecionado ? (
          <div className="flex h-[50vh] flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-fio-forte/50 text-center">
            <CircleHelp className="size-8 text-tinta-3" aria-hidden="true" />
            <p className="t-mao mt-3 text-[24px]">nenhuma pergunta ainda</p>
            <p className="t-corpo mt-1 max-w-sm text-tinta-2">
              Escolha um capítulo e gere perguntas: umas de marcar, outras para responder com
              suas palavras — a IA corrige.
            </p>
          </div>
        ) : !aberto ? (
          <p className="t-meta py-10 text-center text-tinta-2">abrindo…</p>
        ) : (
          <div className="rounded-xl border border-fio bg-papel-cartao p-6">
            <div className="mb-4 flex items-center gap-3">
              <h2 className="min-w-0 flex-1 text-[17px] font-extrabold text-tinta">
                {aberto.titulo}
              </h2>
              <button
                type="button"
                onClick={refazer}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-barra hover:text-tinta"
              >
                <RotateCcw className="size-4" aria-hidden="true" /> Refazer
              </button>
              <button
                type="button"
                onClick={apagar}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-tinta-2 hover:bg-perigo-fundo hover:text-perigo"
              >
                <Trash2 className="size-4" aria-hidden="true" /> Apagar
              </button>
            </div>

            {/* Bolinhas: uma por pergunta, com a cor de como foi. */}
            <div className="mb-5 flex flex-wrap gap-1.5">
              {aberto.perguntas.map((_, i) => {
                const n = aberto.respostas[i]?.nota;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setIndice(i);
                      setRascunho("");
                    }}
                    aria-label={`Pergunta ${i + 1}${n ? ` (${n})` : ""}`}
                    aria-current={i === indice ? "step" : undefined}
                    className={`size-7 rounded-full text-[11.5px] font-bold tabular-nums ring-offset-2 ${
                      n === "certo"
                        ? "bg-verde text-white"
                        : n === "quase"
                          ? "bg-[#e9c75a] text-[#4a3a08]"
                          : n === "errado"
                            ? "bg-perigo text-white"
                            : "bg-barra text-tinta-2"
                    } ${i === indice ? "ring-2 ring-acento" : ""}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            {!pergunta ? (
              <Placar questionario={aberto} refazer={refazer} ver={(i) => setIndice(i)} />
            ) : (
              <div>
                <p className="t-meta mb-1 text-tinta-2">
                  {indice + 1} de {aberto.perguntas.length} ·{" "}
                  {pergunta.tipo === "multipla" ? "marque uma" : "responda com suas palavras"}
                </p>
                <p className="text-[17px] leading-snug font-bold text-tinta">
                  {pergunta.enunciado}
                </p>

                {pergunta.tipo === "multipla" ? (
                  <div className="mt-4 space-y-2">
                    {pergunta.opcoes.map((opcao, i) => {
                      const respondida = typeof resposta?.resposta === "number";
                      const escolhida = resposta?.resposta === i;
                      const certa = i === pergunta.correta;
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={respondida}
                          onClick={() =>
                            responder({ resposta: i, nota: certa ? "certo" : "errado" })
                          }
                          className={`flex w-full items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-[14px] transition-colors ${
                            respondida && certa
                              ? "border-verde bg-[#e7f3ea] text-[#1d5733] dark:bg-[#1d3326] dark:text-verde"
                              : respondida && escolhida
                                ? "border-perigo bg-perigo-fundo text-perigo"
                                : respondida
                                  ? "border-fio text-tinta-2"
                                  : "border-fio-forte/60 text-tinta hover:border-acento hover:bg-acento-fundo"
                          }`}
                        >
                          <span className="mt-px font-bold">{"ABCD"[i]}</span>
                          <span className="flex-1">{opcao}</span>
                          {respondida && certa && <Check className="size-4 shrink-0" aria-label="Certa" />}
                          {respondida && escolhida && !certa && <X className="size-4 shrink-0" aria-label="Errada" />}
                        </button>
                      );
                    })}
                    {typeof resposta?.resposta === "number" && (
                      <div className="post-it mt-4 max-w-xl">
                        <p className="font-mao text-[19px] leading-tight text-acento-forte">
                          {resposta.nota === "certo" ? "isso! " : "não é essa — "}
                          {pergunta.explicacao}
                          {pergunta.pagina ? ` (p. ${pergunta.pagina})` : ""}
                        </p>
                      </div>
                    )}
                  </div>
                ) : resposta?.nota ? (
                  <div className="mt-4">
                    <p className="rounded-lg bg-barra px-3.5 py-2.5 text-[14px] text-tinta">
                      {String(resposta.resposta)}
                    </p>
                    <div className="post-it mt-4 max-w-xl">
                      <p className={`font-mao text-[20px] font-bold ${COR_NOTA[resposta.nota]}`}>
                        {resposta.nota === "certo"
                          ? "acertou!"
                          : resposta.nota === "quase"
                            ? "quase lá!"
                            : "não foi dessa vez"}
                      </p>
                      <p className="font-mao text-[18px] leading-tight text-acento-forte">
                        {resposta.comentario}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4">
                    <textarea
                      value={rascunho}
                      onChange={(e) => {
                        setRascunho(e.target.value);
                        setErro(null);
                      }}
                      rows={4}
                      aria-label="Sua resposta"
                      placeholder="Com suas palavras…"
                      className="w-full resize-y rounded-lg border border-fio-forte/60 bg-papel-cartao px-3.5 py-2.5 text-[14px] text-tinta outline-none focus:border-acento"
                    />
                    {erro && <p className="mt-1 text-[13px] text-perigo">{erro}</p>}
                    <button
                      type="button"
                      onClick={corrigir}
                      disabled={corrigindo}
                      className="mt-2 flex h-9 items-center gap-2 rounded-full bg-acento px-5 text-[13px] font-semibold text-white disabled:opacity-60"
                    >
                      {corrigindo && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                      {corrigindo ? "Corrigindo…" : "Corrigir"}
                    </button>
                  </div>
                )}

                {resposta?.nota && (
                  <button
                    type="button"
                    onClick={() => {
                      setIndice((i) => i + 1);
                      setRascunho("");
                    }}
                    className="mt-5 h-9 rounded-full bg-acento px-5 text-[13px] font-semibold text-white"
                  >
                    {indice + 1 < aberto.perguntas.length ? "Próxima" : "Ver resultado"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Placar({
  questionario,
  refazer,
  ver,
}: {
  questionario: Questionario;
  refazer: () => void;
  ver: (i: number) => void;
}) {
  const total = questionario.perguntas.length;
  const certas = questionario.respostas.filter((r) => r?.nota === "certo").length;
  const quase = questionario.respostas.filter((r) => r?.nota === "quase").length;
  return (
    <div className="py-4 text-center">
      <p className={`t-mao text-[34px] ${certas / total >= 0.7 ? "text-verde" : ""}`}>
        {certas} de {total}
        {certas === total ? " — gabaritou! ✓" : certas / total >= 0.7 ? " — mandou bem" : ""}
      </p>
      {quase > 0 && (
        <p className="t-meta mt-1 text-tinta-2">
          e {quase} {quase === 1 ? "quase" : "quase lá"}
        </p>
      )}
      <p className="t-corpo mx-auto mt-3 max-w-md text-tinta-2">
        Clique numa bolinha para rever a pergunta, ou refaça do começo.
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <button
          type="button"
          onClick={() => ver(0)}
          className="h-9 rounded-full border border-fio-forte px-5 text-[13px] text-tinta hover:bg-barra"
        >
          Rever
        </button>
        <button
          type="button"
          onClick={refazer}
          className="h-9 rounded-full bg-acento px-5 text-[13px] font-semibold text-white"
        >
          Refazer
        </button>
      </div>
    </div>
  );
}
