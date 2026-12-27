"use client";

import { ExternalLink, PenLine, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ADIANTAR_MS,
  ESTADO,
  fimDoDia,
  intervalo,
  LIMITE_SANGUESSUGA,
  NOTAS,
  partesDaLacuna,
  previa,
  type Cartao,
} from "@/lib/flashcards";
import type { Livro } from "./Estudo";
import { EditorCartao } from "./EditorCartao";

type Origem = "novo" | "aprendendo" | "revisao";
type Fila = { aprendendo: Cartao[]; revisoes: Cartao[]; novos: Cartao[] };
type Feito = { antes: Cartao; origem: Origem; nota: number };

const COR_NOTA: Record<number, string> = {
  1: "text-perigo",
  2: "text-tinta-2",
  3: "text-verde",
  4: "text-acento",
};

/// Tempo máximo contado por resposta, como no Anki: parar no meio do cartão
/// não vira um minuto de "estudo".
const MAX_RESPOSTA_MS = 60_000;

const porVencimento = (a: Cartao, b: Cartao) => new Date(a.due).getTime() - new Date(b.due).getTime();

/// A sessão de revisão, por cima da página: um cartão por vez, como ficha
/// pautada no meio da mesa. Espaço mostra a resposta; 1 a 4 respondem
/// (Espaço de novo = Bom); Ctrl+Z desfaz; E edita; Esc sai.
///
/// A ordem é a do Anki: o que está aprendendo entra assim que vence; as
/// revisões e os novos do dia vêm misturados, espalhados por igual; sem mais
/// nada, o que venceria nos próximos 20 minutos entra adiantado.
export default function Revisao({ livro, aoSair }: { livro: Livro; aoSair: () => void }) {
  const [fila, setFila] = useState<Fila | null>(null);
  const [atual, setAtual] = useState<{ cartao: Cartao; origem: Origem } | null>(null);
  const [mostrando, setMostrando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [feitos, setFeitos] = useState<Feito[]>([]);
  const [espera, setEspera] = useState<Date | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [agoraTela, setAgoraTela] = useState(() => new Date());
  const [totais, setTotais] = useState({ novos: 0, revisoes: 0 });
  const inicio = useRef(0);
  const [tempoTotal, setTempoTotal] = useState(0);

  /// Escolhe o próximo cartão e tira ele da fila.
  const escolher = useCallback((f: Fila, mostrados: { novos: number; revisoes: number }) => {
    const agora = Date.now();
    const vence = (c: Cartao) => new Date(c.due).getTime();
    const aprendendo = [...f.aprendendo].sort(porVencimento);

    let escolha: { cartao: Cartao; origem: Origem } | null = null;
    if (aprendendo[0] && vence(aprendendo[0]) <= agora) {
      escolha = { cartao: aprendendo[0], origem: "aprendendo" };
    } else if (f.revisoes.length || f.novos.length) {
      // Novos espalhados entre as revisões, na proporção do dia.
      const total = totais.novos + totais.revisoes || 1;
      const vistos = mostrados.novos + mostrados.revisoes;
      const querNovo =
        !f.revisoes.length ||
        (f.novos.length > 0 && mostrados.novos < ((vistos + 1) * totais.novos) / total);
      escolha = querNovo
        ? { cartao: f.novos[0], origem: "novo" }
        : { cartao: f.revisoes[0], origem: "revisao" };
    } else if (aprendendo[0] && vence(aprendendo[0]) <= agora + ADIANTAR_MS) {
      escolha = { cartao: aprendendo[0], origem: "aprendendo" };
    }

    if (!escolha) {
      setAtual(null);
      setEspera(aprendendo[0] ? new Date(vence(aprendendo[0])) : null);
      setFila(f);
      return;
    }
    const id = escolha.cartao.id;
    setFila({
      aprendendo: f.aprendendo.filter((c) => c.id !== id),
      revisoes: f.revisoes.filter((c) => c.id !== id),
      novos: f.novos.filter((c) => c.id !== id),
    });
    setEspera(null);
    setAtual(escolha);
    setMostrando(false);
    setEditando(false);
    inicio.current = Date.now();
  }, [totais]);

  const mostrados = useCallback(
    (lista: Feito[]) => ({
      novos: lista.filter((f) => f.origem === "novo").length,
      revisoes: lista.filter((f) => f.origem === "revisao").length,
    }),
    [],
  );

  useEffect(() => {
    let vivo = true;
    fetch(`/api/livros/${livro.id}/flashcards/fila`)
      .then((r) => (r.ok ? r.json() : null))
      .then((f: Fila | null) => {
        if (!vivo || !f) return;
        setTotais({ novos: f.novos.length, revisoes: f.revisoes.length });
        setFila(f);
      });
    return () => {
      vivo = false;
    };
  }, [livro.id]);

  // A primeira escolha, assim que a fila e os totais chegam.
  const comecou = useRef(false);
  useEffect(() => {
    if (!fila || comecou.current) return;
    comecou.current = true;
    escolher(fila, { novos: 0, revisoes: 0 });
  }, [fila, escolher]);

  // Esperando um cartão em aprendizagem: confere de tempos em tempos.
  useEffect(() => {
    if (!espera || !fila) return;
    const t = window.setInterval(() => {
      setAgoraTela(new Date());
      if (espera.getTime() - ADIANTAR_MS <= Date.now()) escolher(fila, mostrados(feitos));
    }, 15_000);
    return () => window.clearInterval(t);
  }, [espera, fila, feitos, escolher, mostrados]);

  async function responder(nota: number) {
    if (!atual || !fila || enviando) return;
    setEnviando(true);
    const duracaoMs = Math.min(Date.now() - inicio.current, MAX_RESPOSTA_MS);
    const r = await fetch(`/api/flashcards/${atual.cartao.id}/responder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nota, duracaoMs }),
    }).catch(() => null);
    setEnviando(false);
    if (!r?.ok) return;
    const depois = (await r.json()) as Cartao;
    setTempoTotal((t) => t + duracaoMs);

    const novosFeitos = [...feitos, { antes: atual.cartao, origem: atual.origem, nota }];
    setFeitos(novosFeitos);
    // Ainda aprendendo e volta hoje: fica na sessão.
    const volta =
      (depois.state === ESTADO.aprendendo || depois.state === ESTADO.reaprendendo) &&
      new Date(depois.due) < fimDoDia();
    escolher(
      { ...fila, aprendendo: volta ? [...fila.aprendendo, depois] : fila.aprendendo },
      mostrados(novosFeitos),
    );
  }

  async function desfazer() {
    const ultimo = feitos[feitos.length - 1];
    if (!ultimo || !fila || enviando) return;
    setEnviando(true);
    const r = await fetch(`/api/flashcards/${ultimo.antes.id}/desfazer`, { method: "POST" }).catch(
      () => null,
    );
    setEnviando(false);
    if (!r?.ok) return;
    const restaurado = (await r.json()) as Cartao;
    // O cartão que estava na tela volta para a fila de onde veio — a menos
    // que seja o próprio cartão desfeito (aprendendo, voltou logo em seguida).
    const outro = (c: Cartao) => c.id !== restaurado.id;
    const devolvida: Fila = {
      aprendendo: fila.aprendendo.filter(outro),
      revisoes: fila.revisoes.filter(outro),
      novos: fila.novos.filter(outro),
    };
    if (atual && atual.cartao.id !== restaurado.id) {
      if (atual.origem === "novo") devolvida.novos = [atual.cartao, ...devolvida.novos];
      else if (atual.origem === "revisao") devolvida.revisoes = [atual.cartao, ...devolvida.revisoes];
      else devolvida.aprendendo = [...devolvida.aprendendo, atual.cartao];
    }
    setFila(devolvida);
    setFeitos(feitos.slice(0, -1));
    setAtual({ cartao: restaurado, origem: ultimo.origem });
    setEspera(null);
    setMostrando(false);
    setEditando(false);
    inicio.current = Date.now();
  }

  // Teclado, como no Anki.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (editando) setEditando(false);
        else aoSair();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        desfazer();
        return;
      }
      if (!atual || editando) return;
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        setEditando(true);
        return;
      }
      if (!mostrando) {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          setMostrando(true);
        }
        return;
      }
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        responder(Number(e.key));
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        responder(3);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  // A página por baixo não rola enquanto a revisão está aberta.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const restam = {
    novos: (fila?.novos.length ?? 0) + (atual?.origem === "novo" ? 1 : 0),
    aprendendo: (fila?.aprendendo.length ?? 0) + (atual?.origem === "aprendendo" ? 1 : 0),
    revisar: (fila?.revisoes.length ?? 0) + (atual?.origem === "revisao" ? 1 : 0),
  };
  const totalRestante = restam.novos + restam.aprendendo + restam.revisar;
  const feitoPct = feitos.length / Math.max(1, feitos.length + totalRestante);
  const intervalos = atual && mostrando ? previa(atual.cartao, new Date()) : null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Revisão dos flashcards de ${livro.title}`}
      className="folha-pautada surgir fixed inset-0 z-50 flex flex-col"
    >
      <header className="relative flex h-14 shrink-0 items-center gap-3 border-b border-fio-areia bg-areia px-4">
        <button
          type="button"
          onClick={aoSair}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] text-tinta-2 hover:bg-barra hover:text-tinta"
        >
          <X className="size-4" aria-hidden="true" /> Sair
        </button>
        <p className="min-w-0 flex-1 truncate text-[13px] text-tinta-2">
          revisão · <span className="font-semibold text-tinta">{livro.title}</span>
        </p>
        {/* Quanto falta, nas cores do Anki; o tipo do cartão na tela vai
            sublinhado. */}
        <p className="flex gap-3 text-[15px] font-extrabold tabular-nums" aria-label="Quanto falta">
          {(
            [
              ["novo", restam.novos, "text-acento", "novos"],
              ["aprendendo", restam.aprendendo, "text-margem-tinta", "aprendendo"],
              ["revisao", restam.revisar, "text-verde", "para revisar"],
            ] as const
          ).map(([origem, n, cor, rotulo]) => (
            <span
              key={origem}
              title={rotulo}
              className={`${cor} ${atual?.origem === origem ? "underline decoration-2 underline-offset-4" : ""}`}
            >
              {n}
            </span>
          ))}
        </p>
        <button
          type="button"
          onClick={desfazer}
          disabled={!feitos.length || enviando}
          title="Desfazer a última resposta (Ctrl+Z)"
          aria-label="Desfazer a última resposta"
          className="flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta disabled:opacity-35"
        >
          <Undo2 className="size-4" aria-hidden="true" />
        </button>
        <span
          aria-hidden="true"
          className="absolute bottom-[-1px] left-0 h-[2px] bg-acento transition-[width] duration-300"
          style={{ width: `${Math.round(feitoPct * 100)}%` }}
        />
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 py-8">
        {!fila ? (
          <p className="t-meta mt-20 text-tinta-2">embaralhando…</p>
        ) : atual ? (
          <Ficha
            key={`${atual.cartao.id}-${feitos.length}`}
            livroId={livro.id}
            cartao={atual.cartao}
            origem={atual.origem}
            mostrando={mostrando}
            editando={editando}
            setEditando={setEditando}
            aoEditar={(c) => setAtual({ ...atual, cartao: c })}
          />
        ) : espera ? (
          <div className="mt-20 max-w-md text-center">
            <p className="t-mao text-[30px]">respira um pouco…</p>
            <p className="t-corpo mt-3 text-tinta-2">
              O próximo cartão ainda está aprendendo e volta em{" "}
              <strong className="text-tinta">{intervalo(agoraTela, espera)}</strong>. Pode sair — ele
              espera por você na próxima revisão.
            </p>
            <button
              type="button"
              onClick={aoSair}
              className="mt-6 h-10 rounded-full bg-acento px-5 text-[13px] font-semibold text-white hover:bg-acento-forte"
            >
              Voltar ao baralho
            </button>
          </div>
        ) : (
          <Fim feitos={feitos} tempoMs={tempoTotal} aoSair={aoSair} />
        )}
      </main>

      {atual && !editando && (
        <footer className="shrink-0 border-t border-fio-areia bg-areia px-4 py-4">
          <div className="mx-auto flex max-w-2xl justify-center gap-2">
            {!mostrando ? (
              <button
                type="button"
                onClick={() => setMostrando(true)}
                className="h-12 w-full max-w-sm rounded-full bg-acento text-[14px] font-semibold text-white hover:bg-acento-forte"
              >
                Mostrar resposta
                <span className="ml-2 text-[11px] font-normal opacity-80">espaço</span>
              </button>
            ) : (
              NOTAS.map(({ nota, rotulo, tecla }) => (
                <button
                  key={nota}
                  type="button"
                  disabled={enviando}
                  onClick={() => responder(nota)}
                  className="flex h-14 flex-1 flex-col items-center justify-center rounded-xl border border-fio-forte/60 bg-papel-cartao hover:border-fio-forte hover:bg-barra disabled:opacity-60"
                >
                  <span className="t-meta text-tinta-2">{intervalos?.[nota]}</span>
                  <span className={`text-[14px] font-bold ${COR_NOTA[nota]}`}>
                    {rotulo}
                    <span className="ml-1.5 text-[10.5px] font-normal text-tinta-2">{tecla}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </footer>
      )}
    </div>,
    document.body,
  );
}

/// O cartão como ficha pautada: pergunta em cima; a resposta aparece embaixo
/// da linha ondulada, e a explicação num post-it.
function Ficha({
  livroId,
  cartao: c,
  origem,
  mostrando,
  editando,
  setEditando,
  aoEditar,
}: {
  livroId: string;
  cartao: Cartao;
  origem: Origem;
  mostrando: boolean;
  editando: boolean;
  setEditando: (v: boolean) => void;
  aoEditar: (c: Cartao) => void;
}) {
  const lacuna = c.tipo === "lacuna" ? partesDaLacuna(c.frente) : null;
  const anotacao =
    origem === "novo"
      ? "cartão novo"
      : c.state === ESTADO.reaprendendo
        ? "esse escapou — de novo"
        : origem === "aprendendo"
          ? "aprendendo"
          : `revisão · ${c.reps + 1}ª vez`;

  return (
    <article className="ficha w-full max-w-2xl rounded-xl border border-fio px-8 pt-1 pb-8 shadow-[0_22px_44px_-30px_rgba(31,36,48,0.45)]">
      <div className="flex h-10 items-center gap-3">
        <p className="t-mao flex-1 text-[20px] leading-10 text-margem-tinta">{anotacao}</p>
        {!editando && (
          <button
            type="button"
            onClick={() => setEditando(true)}
            title="Editar este cartão (E)"
            aria-label="Editar este cartão"
            className="flex size-7 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
          >
            <PenLine className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {editando ? (
        <div className="mt-6">
          <EditorCartao
            inicial={c}
            aoCancelar={() => setEditando(false)}
            aoSalvar={async (d) => {
              const r = await fetch(`/api/flashcards/${c.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ frente: d.frente, verso: d.verso, extra: d.extra }),
              }).catch(() => null);
              if (!r?.ok) return (await r?.json().catch(() => null))?.erro ?? "Não salvou.";
              aoEditar((await r.json()) as Cartao);
              setEditando(false);
              return null;
            }}
          />
        </div>
      ) : (
        <>
          <p className="mt-8 text-center text-[22px] leading-[1.45] font-bold text-balance text-tinta">
            {lacuna ? (
              <>
                {lacuna.antes}
                {mostrando ? (
                  <mark className="grifo-recorte">{lacuna.resposta}</mark>
                ) : (
                  <span className="mx-0.5 inline-block min-w-16 rounded-md bg-acento-fundo px-2 text-acento-forte">
                    […]
                  </span>
                )}
                {lacuna.depois}
              </>
            ) : (
              c.frente
            )}
          </p>

          {mostrando && (
            <div className="surgir">
              {!lacuna && (
                <div className="onda-cima mt-7 pt-6">
                  <p className="text-center text-[19px] leading-[1.5] font-semibold text-balance text-acento-forte">
                    {c.verso}
                  </p>
                </div>
              )}
              {c.extra && (
                <div className="post-it mx-auto mt-7 max-w-md">
                  <p className="text-[14px] leading-relaxed text-tinta">{c.extra}</p>
                </div>
              )}
              <p className="t-meta mt-6 flex flex-wrap justify-center gap-x-3 text-tinta-2">
                {c.fonte && <span>{c.fonte}</span>}
                {c.pagina && (
                  <a
                    href={`/ler/${livroId}?p=${c.pagina}`}
                    target="_blank"
                    rel="noopener"
                    className="flex items-center gap-1 hover:text-acento hover:underline"
                  >
                    p. {c.pagina} <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                )}
                {c.lapses >= LIMITE_SANGUESSUGA && (
                  <span className="text-perigo">
                    já escapou {c.lapses} vezes — reescrever ajuda (E)
                  </span>
                )}
              </p>
            </div>
          )}
        </>
      )}
    </article>
  );
}

function Fim({ feitos, tempoMs, aoSair }: { feitos: Feito[]; tempoMs: number; aoSair: () => void }) {
  const lembrou = feitos.filter((f) => f.nota > 1).length;
  const minutos = Math.max(1, Math.round(tempoMs / 60_000));
  return (
    <div className="mt-16 max-w-md text-center">
      <p className="t-mao text-[34px] text-verde">acabou por hoje ✓</p>
      {feitos.length > 0 ? (
        <p className="t-corpo mt-4 text-tinta-2">
          <strong className="text-tinta">{feitos.length}</strong>{" "}
          {feitos.length === 1 ? "resposta" : "respostas"} em uns {minutos} min, lembrando{" "}
          <strong className="text-tinta">{Math.round((lembrou / feitos.length) * 100)}%</strong> das
          vezes. O resto o FSRS reagenda para o dia certo.
        </p>
      ) : (
        <p className="t-corpo mt-4 text-tinta-2">Nada vencido agora. Volta amanhã.</p>
      )}
      <button
        type="button"
        onClick={aoSair}
        className="mt-6 h-10 rounded-full bg-acento px-5 text-[13px] font-semibold text-white hover:bg-acento-forte"
      >
        Voltar ao baralho
      </button>
    </div>
  );
}
