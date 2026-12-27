import Lombada from "@/app/componentes/Lombada";
import MetaAnual from "@/app/componentes/MetaAnual";
import { lerEstatisticas } from "@/lib/estatisticas";
import { prisma } from "@/lib/prisma";
import {
  BarrasMarcaTexto,
  CalendarioDoMes,
  Colunas,
  duracao,
  FOLHA,
  INICIAIS_MES,
  nomeDoMes as nomeDoMesNoAno,
  Numeros,
} from "./comum";

/// Quantas vagas a estante desenha no máximo. Uma meta de 100 livros não
/// precisa de 100 lombadas pontilhadas; o resto vira "+N".
const VAGAS_NA_ESTANTE = 40;

/// Um vão da estante: altura de uma prateleira (66px, ver `.estante`), com o
/// livro apoiado na tábua.
const VAO = "flex h-[66px] min-w-6 items-end justify-center pb-[3px]";

/// O painel dos livros: a meta do ano na estante, o calendário de leitura,
/// os terminados por mês, o último grifo e as etiquetas.
export default async function PainelLivros({ agora }: { agora: Date }) {
  const ano = agora.getFullYear();
  const mes = agora.getMonth();
  const inicioDoAno = new Date(ano, 0, 1);

  const [
    { meta, sequencia, dias },
    livros,
    totalGrifos,
    totalNotas,
    ultimoGrifo,
    [maisGrifado],
  ] = await Promise.all([
    lerEstatisticas(),
    prisma.book.findMany({
      select: {
        id: true,
        title: true,
        status: true,
        percent: true,
        totalPages: true,
        coverPath: true,
        finishedAt: true,
        segundosLendo: true,
        tags: { select: { tag: { select: { name: true } } } },
      },
    }),
    prisma.highlight.count(),
    prisma.highlight.count({
      where: { AND: [{ note: { not: null } }, { note: { not: "" } }] },
    }),
    prisma.highlight.findFirst({
      orderBy: { createdAt: "desc" },
      select: { texto: true, book: { select: { title: true } } },
    }),
    prisma.highlight.groupBy({
      by: ["bookId"],
      _count: { bookId: true },
      orderBy: { _count: { bookId: "desc" } },
      take: 1,
    }),
  ]);

  // ── Números do topo ────────────────────────────────────────────────────
  const lidos = livros.filter((l) => l.status === "lido");
  // Mesma regra da aba "Lendo" da biblioteca.
  const lendo = livros.filter(
    (l) => l.status !== "lido" && (l.status === "lendo" || l.percent > 0),
  );
  // Estimativa: livro terminado conta inteiro; o resto, pela porcentagem.
  // Sem contagem de páginas, o livro fica de fora da soma.
  const paginas = livros.reduce(
    (soma, l) =>
      l.totalPages
        ? soma +
          (l.status === "lido"
            ? l.totalPages
            : Math.round(l.percent * l.totalPages))
        : soma,
    0,
  );

  // Medido no leitor: só conta com a aba à vista e alguém mexendo nela.
  const segundos = livros.reduce((soma, l) => soma + l.segundosLendo, 0);

  const numeros: [string, string][] = [
    [String(livros.length), "no acervo"],
    [String(lendo.length), "lendo"],
    [String(lidos.length), "lidos"],
    [paginas.toLocaleString("pt-BR"), "páginas lidas"],
    [duracao(segundos), "de leitura"],
  ];

  // ── Estante da meta ────────────────────────────────────────────────────
  const doAno = lidos
    .filter((l) => l.finishedAt && l.finishedAt >= inicioDoAno)
    .sort(
      (a, b) =>
        (a.finishedAt?.getTime() ?? 0) - (b.finishedAt?.getTime() ?? 0),
    );
  const faltam = Math.max(meta - doAno.length, 0);
  const vagas = Math.min(faltam, Math.max(VAGAS_NA_ESTANTE - doAno.length, 0));
  const batida = doAno.length >= meta;

  // ── Terminados por mês ─────────────────────────────────────────────────
  const porMes = Array.from({ length: mes + 1 }, (_, m) =>
    doAno.filter((l) => l.finishedAt?.getMonth() === m),
  );
  const nomeDoMes = (m: number) => nomeDoMesNoAno(ano, m);

  // ── Calendário do mês ──────────────────────────────────────────────────
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const prefixo = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  /// Segundos lidos em cada dia do mês; `null` = dia sem leitura.
  const segundosNoDia = Array.from({ length: diasNoMes }, (_, i) => {
    const data = `${prefixo}-${String(i + 1).padStart(2, "0")}`;
    return dias.has(data) ? (dias.get(data) ?? 0) : null;
  });
  const leuNoDia = segundosNoDia.map((s) => s !== null);
  const diasLidos = leuNoDia.filter(Boolean).length;
  const segundosNoMes = segundosNoDia.reduce<number>((a, s) => a + (s ?? 0), 0);
  const hoje = agora.getDate();

  // ── O que você lê ──────────────────────────────────────────────────────
  // Pelas etiquetas do que foi lido ou começado; se nada disso tem
  // etiqueta, pelo acervo inteiro.
  const lidosOuComecados = livros.filter(
    (l) => l.status === "lido" || l.status === "lendo" || l.percent > 0,
  );
  const doQueLeu = lidosOuComecados.some((l) => l.tags.length > 0);
  const contagem = new Map<string, number>();
  for (const l of doQueLeu ? lidosOuComecados : livros) {
    for (const { tag } of l.tags) {
      contagem.set(tag.name, (contagem.get(tag.name) ?? 0) + 1);
    }
  }
  const etiquetas = [...contagem]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .slice(0, 5);

  const tituloMaisGrifado = maisGrifado
    ? livros.find((l) => l.id === maisGrifado.bookId)?.title
    : undefined;

  return (
    <>
      <Numeros itens={numeros} />

      {/* A meta como estante: cada livro terminado no ano é uma lombada
          com a cor da capa, e o que falta são vagas pontilhadas. */}
      <section className={FOLHA}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="t-mao text-[22px]">a meta do ano, na estante</h2>
          <MetaAnual meta={meta} />
        </div>

        <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-1">
          <ul
            aria-label={`Livros terminados em ${ano}`}
            className="estante flex min-w-0 flex-wrap gap-x-[5px] px-1"
          >
            {doAno.map((l) => (
              <li key={l.id} className={VAO}>
                <Lombada
                  forma="lombada"
                  id={l.id}
                  titulo={l.title}
                  temCapa={Boolean(l.coverPath)}
                  paginas={l.totalPages}
                />
                <span className="sr-only">{l.title}</span>
              </li>
            ))}
            {Array.from({ length: vagas }, (_, i) => (
              <li key={`vaga-${i}`} aria-hidden="true" className={VAO}>
                <span className="block h-[52px] w-4 rounded-[2px] border-[1.5px] border-dashed border-fio-forte/70" />
              </li>
            ))}
            {faltam > vagas && (
              <li aria-hidden="true" className={VAO}>
                <span className="t-mao mb-1 text-[17px] text-tinta-2">
                  +{faltam - vagas}
                </span>
              </li>
            )}
          </ul>

          <p
            className={`t-mao mb-2 text-[20px] ${batida ? "text-verde" : ""}`}
          >
            {batida
              ? `meta batida! ${doAno.length} de ${meta} ✓`
              : `${doAno.length} de ${meta} — faltam ${faltam}, bora!`}
          </p>
        </div>

        <p className="t-meta mt-2 text-tinta-2">
          Cada lombada é um livro que você terminou em {ano}, com a cor da
          capa. Livro mais grosso, lombada mais grossa.
        </p>
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* Calendário do mês: dia com leitura circulado de caneta. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">{nomeDoMes(mes)}</h2>
          <p className="sr-only">
            Em {nomeDoMes(mes)} você leu em {diasLidos}{" "}
            {diasLidos === 1 ? "dia" : "dias"}
            {segundosNoMes > 0 && `, ${duracao(segundosNoMes)} no total`}.
          </p>
          <CalendarioDoMes
            ano={ano}
            mes={mes}
            hoje={hoje}
            dias={segundosNoDia.map((segundosDoDia) => ({
              marcado: segundosDoDia !== null,
              // Meia hora ou mais: dia de leitura de verdade.
              forte: (segundosDoDia ?? 0) >= 1800,
              titulo: segundosDoDia ? `${duracao(segundosDoDia)} de leitura` : undefined,
            }))}
          />
          {segundosNoMes > 0 && (
            <p className="t-meta mt-1 text-tinta-2">
              {duracao(segundosNoMes)} lendo este mês
            </p>
          )}
          <p className="t-mao mt-2 text-[20px]">
            {sequencia >= 2
              ? `${sequencia} dias seguidos!`
              : sequencia === 1
                ? "começou a sequência!"
                : "bora ler hoje?"}
          </p>
        </section>

        {/* Livros terminados por mês, empilhados como tijolinhos. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">terminados por mês</h2>
          <ul className="sr-only">
            {porMes.map((doMes, m) => (
              <li key={m}>
                {nomeDoMes(m)}: {doMes.length}{" "}
                {doMes.length === 1 ? "livro" : "livros"}
              </li>
            ))}
          </ul>
          <Colunas
            colunas={porMes.map((doMes) =>
              doMes.map((l) => (
                <Lombada
                  key={l.id}
                  forma="tijolo"
                  id={l.id}
                  titulo={l.title}
                  temCapa={Boolean(l.coverPath)}
                  paginas={l.totalPages}
                />
              )),
            )}
            rotulos={INICIAIS_MES.slice(0, mes + 1)}
            marca={{ indice: mes, texto: "esse mês ↓" }}
          />
          <p className="t-meta mt-2 text-tinta-2">
            Cada tijolinho é um livro.
          </p>
        </section>

        {/* O último grifo, com o marca-texto de volta em cima. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">seu último grifo</h2>
          {ultimoGrifo ? (
            <>
              <blockquote className="mt-2 line-clamp-4 text-[13px] leading-relaxed text-tinta">
                <span className="marca-texto mx-0 box-decoration-clone px-1">
                  {ultimoGrifo.texto}
                </span>
              </blockquote>
              <p className="t-meta mt-1.5 truncate text-tinta-2">
                {ultimoGrifo.book.title}
              </p>
            </>
          ) : (
            <p className="t-meta mt-2 text-tinta-2">
              Nenhum grifo ainda. No leitor, selecione um trecho para
              grifar.
            </p>
          )}
          <p className="t-meta mt-3 text-tinta-2">
            <span className="text-[17px] font-extrabold text-tinta tabular-nums">
              {totalGrifos}
            </span>{" "}
            {totalGrifos === 1 ? "grifo" : "grifos"} ·{" "}
            <span className="text-[17px] font-extrabold text-tinta tabular-nums">
              {totalNotas}
            </span>{" "}
            {totalNotas === 1 ? "nota" : "notas"}
          </p>
          {tituloMaisGrifado && (
            <p className="t-mao mt-1 max-w-full truncate text-[18px]">
              mais grifado: {tituloMaisGrifado}
            </p>
          )}
        </section>

        {/* Do que é feita a leitura, em passadas de marca-texto. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">o que você lê</h2>
          {etiquetas.length > 0 ? (
            <>
              <BarrasMarcaTexto itens={etiquetas} unidade={["livro", "livros"]} />
              <p className="t-meta mt-3 text-tinta-2">
                {doQueLeu
                  ? "Pelas etiquetas do que você leu e está lendo."
                  : "Pelas etiquetas do acervo."}
              </p>
            </>
          ) : (
            <p className="t-meta mt-2 text-tinta-2">
              Sem etiquetas ainda. Dá para pôr em Editar, no painel do
              livro.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
