"use client";

import { Download, FileUp, Languages, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";

export type TraducaoMesa = {
  id: string;
  nome: string;
  titulo: string | null;
  paginas: number;
  feitas: number;
  estado: "traduzindo" | "pronto" | "erro";
  erro: string | null;
  quando: string;
};

type Andamento = Pick<TraducaoMesa, "estado" | "erro" | "paginas" | "feitas">;

/// Soltar o PDF (aqui ou em qualquer canto da página) ou escolher no botão;
/// embaixo, as traduções, da mais nova para a mais velha. As que estão
/// andando se atualizam sozinhas.
export default function MesaTraducoes({ traducoes }: { traducoes: TraducaoMesa[] }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState<{ chave: string; nome: string }[]>([]);
  const [andamento, setAndamento] = useState<Record<string, Andamento>>({});
  const [apagadas, setApagadas] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);

  const lista = traducoes
    .filter((t) => !apagadas.has(t.id))
    .map((t) => ({ ...t, ...andamento[t.id] }));
  const andando = lista
    .filter((t) => t.estado === "traduzindo")
    .map((t) => t.id)
    .join(",");

  // Enquanto houver tradução andando, pergunta como vai a cada 2 s. Terminou
  // uma, a página se refaz para trazer o título traduzido.
  useEffect(() => {
    if (!andando) return;
    let parado = false;
    const t = window.setInterval(async () => {
      const r = await fetch(`/api/traducoes/andamento?ids=${andando}`).catch(() => null);
      const novos: (Andamento & { id: string })[] = r?.ok ? await r.json() : [];
      if (parado || !novos.length) return;
      setAndamento((a) => ({ ...a, ...Object.fromEntries(novos.map((n) => [n.id, n])) }));
      if (novos.some((n) => n.estado !== "traduzindo")) router.refresh();
    }, 2000);
    return () => {
      parado = true;
      window.clearInterval(t);
    };
  }, [andando, router]);

  const enviar = useCallback(
    async (arquivos: File[]) => {
      const pdfs = arquivos.filter(
        (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name),
      );
      if (!pdfs.length) {
        setAviso("Só dá pra traduzir PDF.");
        return;
      }
      setAviso(null);
      await Promise.all(
        pdfs.map(async (arquivo) => {
          const chave = crypto.randomUUID();
          setEnviando((e) => [...e, { chave, nome: arquivo.name.replace(/\.pdf$/i, "") }]);
          const form = new FormData();
          form.append("arquivo", arquivo);
          const r = await fetch("/api/traducoes", { method: "POST", body: form }).catch(
            () => null,
          );
          const dados = r ? await r.json().catch(() => null) : null;
          if (!r?.ok) setAviso(dados?.erro ?? `Não deu pra enviar “${arquivo.name}”.`);
          // O cartão provisório só sai junto com a chegada do de verdade.
          startTransition(() => {
            router.refresh();
            setEnviando((e) => e.filter((x) => x.chave !== chave));
          });
        }),
      );
    },
    [router],
  );

  // Arrastar um arquivo para qualquer canto da página já vale.
  useEffect(() => {
    let dentro = 0;
    const temArquivo = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    const entrar = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      dentro++;
      setArrastando(true);
    };
    const sair = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      dentro = Math.max(0, dentro - 1);
      if (!dentro) setArrastando(false);
    };
    const sobre = (e: DragEvent) => {
      if (temArquivo(e)) e.preventDefault();
    };
    const soltar = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      dentro = 0;
      setArrastando(false);
      enviar(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", entrar);
    window.addEventListener("dragleave", sair);
    window.addEventListener("dragover", sobre);
    window.addEventListener("drop", soltar);
    return () => {
      window.removeEventListener("dragenter", entrar);
      window.removeEventListener("dragleave", sair);
      window.removeEventListener("dragover", sobre);
      window.removeEventListener("drop", soltar);
    };
  }, [enviar]);

  async function refazer(t: TraducaoMesa) {
    setAndamento((a) => ({ ...a, [t.id]: { ...t, estado: "traduzindo", erro: null } }));
    await fetch(`/api/traducoes/${t.id}/refazer`, { method: "POST" }).catch(() => null);
    router.refresh();
  }

  async function apagar(id: string) {
    setApagadas((a) => new Set(a).add(id));
    await fetch(`/api/traducoes/${id}`, { method: "DELETE" }).catch(() => null);
    router.refresh();
  }

  // Mais de uma na fila: só a da frente anda; as outras esperam a vez.
  const daFrente = lista.find((t) => t.estado === "traduzindo" && t.paginas > 0)?.id;

  return (
    <div className="entrada mx-auto max-w-3xl">
      <button
        type="button"
        onClick={() => seletor.current?.click()}
        className={`group flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-8 py-10 text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-acento/40 ${
          arrastando
            ? "border-acento bg-acento-fundo"
            : "border-fio-forte/50 bg-papel-cartao hover:border-acento"
        }`}
      >
        <Languages className="size-8 text-acento" aria-hidden="true" />
        <span className="t-mao mt-3 text-[30px]">
          {arrastando ? "pode soltar!" : "solta o PDF aqui"}
        </span>
        <span className="t-corpo mt-2 max-w-md text-tinta-2">
          Em inglês. A IA traduz pro português e te devolve outro PDF, pronto pra ler.
        </span>
        <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-acento px-4 py-2 text-[13px] font-semibold text-white group-hover:bg-acento-forte">
          <FileUp className="size-4" aria-hidden="true" />
          Escolher PDF
        </span>
        <span className="t-meta mt-3 text-tinta-2">até 100 MB · dá pra mandar vários de uma vez</span>
      </button>
      <input
        ref={seletor}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          enviar(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      {aviso && (
        <p role="alert" className="t-meta mt-3 text-center text-perigo">
          {aviso}
        </p>
      )}

      {(lista.length > 0 || enviando.length > 0) && (
        <>
          <h2 className="t-mao mt-12 text-[24px]">suas traduções ↓</h2>
          <ul className="mt-4 space-y-3">
            {enviando.map((e) => (
              <li key={e.chave} className="cartao-artigo flex items-start gap-4 px-4 py-3.5">
                <Folha pronta={false} />
                <div className="min-w-0 flex-1">
                  <p className="t-livro truncate text-tinta">{e.nome}</p>
                  <p className="t-meta mt-0.5 text-tinta-2">enviando…</p>
                </div>
              </li>
            ))}
            {lista.map((t) => (
              <Cartao
                key={t.id}
                traducao={t}
                naFila={t.estado === "traduzindo" && t.paginas === 0 && Boolean(daFrente)}
                aoRefazer={() => refazer(t)}
                aoApagar={() => apagar(t.id)}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/// A folhinha do lado de cada tradução: "EN" enquanto traduz, "PT" pronta.
function Folha({ pronta }: { pronta: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative mt-0.5 flex h-11 w-[34px] shrink-0 items-end justify-center rounded-[3px] border border-fio-forte/60 bg-white pb-1.5"
    >
      <span className="absolute -top-px -right-px size-2.5 rounded-bl-[3px] border-b border-l border-fio-forte/60 bg-papel" />
      <span
        className={`text-[10px] font-extrabold tracking-wide ${pronta ? "text-acento" : "text-tinta-3"}`}
      >
        {pronta ? "PT" : "EN"}
      </span>
    </div>
  );
}

function Cartao({
  traducao: t,
  naFila,
  aoRefazer,
  aoApagar,
}: {
  traducao: TraducaoMesa;
  naFila: boolean;
  aoRefazer: () => void;
  aoApagar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const arquivo = `/api/traducoes/${t.id}/arquivo`;
  const porcento = t.paginas ? Math.round((t.feitas / t.paginas) * 100) : 0;

  return (
    <li className="cartao-artigo flex items-start gap-4 px-4 py-3.5">
      <Folha pronta={t.estado === "pronto"} />

      <div className="min-w-0 flex-1">
        <p className="t-livro truncate text-tinta" title={t.titulo ?? t.nome}>
          {t.titulo ?? t.nome}
        </p>
        <p className="t-meta mt-0.5 flex min-w-0 items-center gap-1.5 text-tinta-2">
          <a
            href={`${arquivo}?original=1`}
            target="_blank"
            rel="noreferrer"
            title="Abrir o original"
            className="truncate hover:text-acento hover:underline"
          >
            {t.nome}.pdf
          </a>
          {t.paginas > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                {t.paginas} {t.paginas === 1 ? "pág" : "págs"}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{t.quando}</span>
        </p>

        {t.estado === "traduzindo" && (
          <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
            <div
              role="progressbar"
              aria-valuenow={porcento}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tradução"
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-barra"
            >
              <div
                className="h-full rounded-full bg-acento transition-[width] duration-500"
                style={{ width: `${Math.max(porcento, 3)}%` }}
              />
            </div>
            <span className="t-meta shrink-0 text-tinta-2">
              {naFila
                ? "esperando a da frente"
                : t.paginas
                  ? `${t.feitas} de ${t.paginas} págs`
                  : "abrindo o PDF"}
            </span>
          </div>
        )}
        {t.estado === "erro" && (
          <p className="t-meta mt-1.5 line-clamp-2 text-tinta-2">{t.erro}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 self-center">
        {confirmando ? (
          <>
            <span className="t-meta mr-1 text-tinta-2">apagar?</span>
            <button
              type="button"
              onClick={aoApagar}
              className="rounded-full bg-perigo px-3 py-1 text-[12px] font-semibold text-white hover:opacity-90"
            >
              Apagar
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              className="rounded-full px-3 py-1 text-[12px] font-semibold text-tinta-2 hover:bg-barra hover:text-tinta"
            >
              Não
            </button>
          </>
        ) : (
          <>
            {t.estado === "traduzindo" && (
              <span className="t-mao mr-2 text-[20px]">{naFila ? "na fila…" : "traduzindo…"}</span>
            )}
            {t.estado === "erro" && (
              <>
                <span className="t-mao mr-2 text-[20px] text-perigo">não deu ✗</span>
                <button
                  type="button"
                  onClick={aoRefazer}
                  className="rounded-full bg-acento px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-acento-forte"
                >
                  Tentar de novo
                </button>
              </>
            )}
            {t.estado === "pronto" && (
              <>
                <a
                  href={arquivo}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full bg-acento px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-acento-forte"
                >
                  Abrir
                </a>
                <a
                  href={`${arquivo}?baixar=1`}
                  download
                  aria-label="Baixar o PDF traduzido"
                  title="Baixar"
                  className="flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
                >
                  <Download className="size-4" aria-hidden="true" />
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => setConfirmando(true)}
              aria-label="Apagar a tradução"
              title="Apagar"
              className="flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-perigo"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
