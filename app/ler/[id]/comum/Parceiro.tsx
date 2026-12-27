"use client";

import { ArrowUp, Camera, Square, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

type Mensagem = {
  id: string;
  papel: "voce" | "parceiro";
  texto: string;
  contexto?: string | null;
};

export type Contexto = { onde: string; textoDaPagina: string | null };
export type Foto = { dados: string; tipo: "image/jpeg" | "image/png" };

/// O parceiro de leitura: uma conversa sobre o livro, dentro do leitor.
/// Cada pergunta leva junto onde você está e o texto da página — e o trecho
/// selecionado, quando veio da bolha "Perguntar".
///
/// Livro escaneado não tem texto para mandar: aí vai uma foto da página, e o
/// Claude lê pela imagem. Liga sozinho quando a página não tem texto, e à mão
/// pelo botão da câmera (texto extraído embaralhado, tabela, figura).
///
/// Nos artigos da aba Artigos é a mesma conversa, com `sobre="artigo"`: lá o
/// servidor já manda o artigo inteiro, e não há texto de página.
export default function Parceiro({
  endereco,
  sobre = "livro",
  obterContexto,
  trecho,
  aoLimparTrecho,
  obterFoto,
  paginaSemTexto = false,
}: {
  /// A rota da conversa: `/api/livros/<id>/parceiro` ou
  /// `/api/avulsos/<id>/parceiro`.
  endereco: string;
  sobre?: "livro" | "artigo";
  obterContexto: () => Promise<Contexto>;
  trecho: string | null;
  aoLimparTrecho: () => void;
  /// Só no PDF: a página atual como imagem.
  obterFoto?: () => Promise<Foto | null>;
  paginaSemTexto?: boolean;
}) {
  const [comFoto, setComFoto] = useState(false);
  const fotoLigada = Boolean(obterFoto) && (comFoto || paginaSemTexto);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [texto, setTexto] = useState("");
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const cancelar = useRef<AbortController | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  /// A lista acompanha a resposta só se você já estava no fim dela — quem
  /// subiu para reler algo não é puxado de volta a cada palavra.
  const grudado = useRef(true);

  useEffect(() => {
    let vivo = true;
    fetch(endereco)
      .then((r) => (r.ok ? r.json() : []))
      .then((m: Mensagem[]) => {
        if (!vivo) return;
        setMensagens(m);
        setCarregou(true);
      })
      .catch(() => setCarregou(true));
    return () => {
      vivo = false;
      cancelar.current?.abort();
    };
  }, [endereco]);

  async function recomecar() {
    if (!confirm("Apagar a conversa e começar outra?")) return;
    await fetch(endereco, { method: "DELETE" });
    setMensagens([]);
    setErro(null);
  }

  useEffect(() => {
    const el = lista.current;
    if (el && grudado.current) el.scrollTop = el.scrollHeight;
  }, [mensagens, respondendo, erro]);

  // Pergunta nova vinda da bolha: foco no campo, trecho já anexado.
  useEffect(() => {
    if (trecho) campo.current?.focus();
  }, [trecho]);

  async function perguntar(pergunta: string) {
    const limpa = pergunta.trim();
    if (!limpa || respondendo !== null) return;

    setErro(null);
    setTexto("");
    // Pergunta nova: volta a acompanhar o fim da conversa.
    grudado.current = true;
    setRespondendo("");
    const contexto = await obterContexto();
    const trechoDaVez = trecho;
    aoLimparTrecho();

    // Página sem texto de verdade (escaneada) vai com foto mesmo sem o
    // botão ligado: sem ela, o parceiro não teria o que ler.
    const letras = (contexto.textoDaPagina ?? "").replace(/\s/g, "").length;
    const foto =
      obterFoto && (comFoto || letras < 80)
        ? await obterFoto().catch(() => null)
        : null;

    setMensagens((atuais) => [
      ...atuais,
      {
        id: `local-${Date.now()}`,
        papel: "voce",
        texto: limpa,
        contexto: trechoDaVez
          ? `“${trechoDaVez.slice(0, 280)}”`
          : foto
            ? `foto da ${contexto.onde}`
            : contexto.onde,
      },
    ]);

    const controle = new AbortController();
    cancelar.current = controle;
    let resposta = "";

    try {
      const r = await fetch(endereco, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pergunta: limpa,
          onde: contexto.onde,
          trecho: trechoDaVez,
          textoDaPagina: contexto.textoDaPagina?.slice(0, 12000) ?? null,
          foto,
        }),
        signal: controle.signal,
      });
      if (!r.ok || !r.body) throw new Error("falhou");

      const leitor = r.body.getReader();
      const decodificador = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        buffer += decodificador.decode(value, { stream: true });
        const eventos = buffer.split("\n\n");
        buffer = eventos.pop() ?? "";
        for (const evento of eventos) {
          const linha = evento.replace(/^data: /, "");
          try {
            const dado = JSON.parse(linha) as { t?: string; erro?: string };
            if (dado.t) {
              resposta += dado.t;
              setRespondendo(resposta);
            }
            if (dado.erro) setErro(dado.erro);
          } catch {
            // evento incompleto: chega no próximo pedaço
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setErro("Não consegui falar com o parceiro. Tente de novo.");
      }
    } finally {
      cancelar.current = null;
      if (resposta) {
        setMensagens((atuais) => [
          ...atuais,
          { id: `local-${Date.now()}-p`, papel: "parceiro", texto: resposta },
        ]);
      }
      setRespondendo(null);
    }
  }

  const sugestoes = trecho
    ? ["Me explica esse trecho", "Qual a ideia principal aqui?", "Dá um exemplo prático disso"]
    : sobre === "artigo"
      ? [
          "Resume o artigo em 5 pontos",
          "Qual o argumento mais fraco aqui?",
          "Me faz 3 perguntas pra ver se entendi",
        ]
      : [
          "Resume o que eu li até aqui",
          "O que o autor quer dizer nesta página?",
          "Me faz 3 perguntas pra ver se entendi",
        ];

  return (
    <div className="flex h-full flex-col">
      {/* Só a conversa rola; a caixa de pergunta fica sempre embaixo. */}
      <div
        ref={lista}
        onScroll={(e) => {
          const el = e.currentTarget;
          grudado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="-mx-4 min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4"
      >
        {mensagens.length > 0 && respondendo === null && (
          <div className="-mt-1 flex justify-end">
            <button
              type="button"
              onClick={recomecar}
              className="text-[11.5px] text-(--l-tinta-2) hover:text-(--l-tinta) hover:underline"
            >
              Nova conversa
            </button>
          </div>
        )}
        {carregou && mensagens.length === 0 && respondendo === null && (
          <div className="mt-1">
            <p className="text-[13px] leading-relaxed text-(--l-tinta-2)">
              {sobre === "artigo"
                ? "Pergunta o que quiser sobre o artigo — eu li ele inteiro. Selecione um trecho do texto para perguntar só dele."
                : "Travou em alguma parte? Pergunta aqui. Eu leio a página em que você está — ou o trecho que você selecionar — e a gente conversa."}
            </p>
          </div>
        )}

        {mensagens.map((m) => (
          <Balao key={m.id} mensagem={m} />
        ))}

        {respondendo !== null && (
          <Balao
            mensagem={{ id: "agora", papel: "parceiro", texto: respondendo }}
            digitando
          />
        )}

        {erro && (
          <p role="alert" className="rounded-lg bg-perigo-fundo p-3 text-[12.5px] leading-snug text-perigo">
            {erro}
          </p>
        )}
      </div>

      <div className="-mx-4 shrink-0 border-t border-(--l-fio) bg-(--l-cartao) px-4 pt-3 pb-3">
        {respondendo === null && mensagens.length === 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {sugestoes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => perguntar(s)}
                className="rounded-full border border-(--l-fio) px-2.5 py-1 text-[12px] hover:border-(--acento) hover:text-(--l-realce-tinta)"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {trecho && (
          <div className="mb-2 flex items-start gap-2 rounded-lg bg-(--l-realce) p-2 text-[12px]">
            <p className="line-clamp-3 flex-1 italic">“{trecho}”</p>
            <button
              type="button"
              onClick={aoLimparTrecho}
              aria-label="Tirar o trecho"
              className="leitor-icone size-6"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {obterFoto && paginaSemTexto && !trecho && (
          <p className="mb-2 flex items-center gap-1.5 text-[11.5px] text-(--l-tinta-2)">
            <Camera className="size-3.5 shrink-0" aria-hidden="true" />
            Essa página quase não tem texto que eu consiga ler — mando uma
            foto dela.
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            perguntar(texto);
          }}
          className="flex items-end gap-1 rounded-2xl border border-(--l-fio) p-1.5 focus-within:border-(--acento)"
        >
          {obterFoto && (
            <button
              type="button"
              onClick={() => setComFoto((c) => !c)}
              disabled={paginaSemTexto}
              aria-pressed={fotoLigada}
              aria-label={
                fotoLigada
                  ? "Foto da página ligada"
                  : "Mandar uma foto da página junto"
              }
              title={
                paginaSemTexto
                  ? "Página sem texto legível: a foto vai sempre"
                  : fotoLigada
                    ? "A foto da página vai junto — clique para não mandar"
                    : "Mandar uma foto da página junto (texto embaralhado, tabela, figura)"
              }
              className={`flex size-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                fotoLigada
                  ? "bg-(--l-realce) text-(--l-realce-tinta)"
                  : "text-(--l-tinta-2) hover:bg-(--l-realce) hover:text-(--l-tinta)"
              } disabled:cursor-default`}
            >
              <Camera className="size-4" aria-hidden="true" />
            </button>
          )}
          <textarea
            ref={campo}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                perguntar(texto);
              }
            }}
            rows={Math.min(5, Math.max(1, texto.split("\n").length))}
            placeholder={
              trecho
                ? "O que você quer saber desse trecho?"
                : `Pergunta sobre o ${sobre}…`
            }
            aria-label="Pergunta ao parceiro"
            className="max-h-32 min-h-8 flex-1 resize-none bg-transparent px-2 py-1.5 text-[13px] outline-none placeholder:text-(--l-tinta-2)"
          />
          {respondendo !== null ? (
            <button
              type="button"
              onClick={() => cancelar.current?.abort()}
              aria-label="Parar"
              title="Parar"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--l-tinta) text-(--l-cartao)"
            >
              <Square className="size-3" fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!texto.trim()}
              aria-label="Perguntar"
              title="Perguntar"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--acento) text-white disabled:opacity-35"
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          )}
        </form>
        <p className="mt-1.5 text-center text-[10.5px] text-(--l-tinta-2)">
          Sonnet, esforço extra, pelo seu plano Pro · pode errar
        </p>
      </div>
    </div>
  );
}

function Balao({ mensagem, digitando }: { mensagem: Mensagem; digitando?: boolean }) {
  if (mensagem.papel === "voce") {
    return (
      <div className="ml-8">
        {mensagem.contexto && (
          <p className="mb-1 truncate text-right text-[11px] text-(--l-tinta-2)">
            {mensagem.contexto}
          </p>
        )}
        <p className="rounded-2xl rounded-br-md bg-(--l-realce) px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap">
          {mensagem.texto}
        </p>
      </div>
    );
  }
  return (
    <div className="mr-2">
      <p className="t-mao mb-0.5 text-[17px]">parceiro</p>
      <div className="space-y-2 text-[13.5px] leading-relaxed">
        {mensagem.texto ? (
          <Texto conteudo={mensagem.texto} />
        ) : (
          <p className="text-(--l-tinta-2)">pensando…</p>
        )}
        {digitando && mensagem.texto && (
          <span aria-hidden="true" className="inline-block h-3.5 w-1.5 animate-pulse bg-(--l-tinta-2) align-middle" />
        )}
      </div>
    </div>
  );
}

/// Markdown mínimo: parágrafos, listas e **negrito**. Sem HTML cru: o texto
/// vem de fora e vira elementos React.
function Texto({ conteudo }: { conteudo: string }) {
  const blocos = conteudo.split(/\n{2,}/);
  return (
    <>
      {blocos.map((bloco, i) => {
        const linhas = bloco.split("\n");
        const lista = linhas.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (lista) {
          const numerada = /^\s*\d/.test(linhas[0]);
          const Tag = numerada ? "ol" : "ul";
          return (
            <Tag key={i} className={`${numerada ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
              {linhas.map((l, j) => (
                <li key={j}>{negrito(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""))}</li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {negrito(bloco)}
          </p>
        );
      })}
    </>
  );
}

function negrito(linha: string): ReactNode {
  return linha.split(/(\*\*[^*]+\*\*)/).map((parte, i) =>
    parte.startsWith("**") && parte.endsWith("**") ? (
      <strong key={i}>{parte.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{parte}</Fragment>
    ),
  );
}
