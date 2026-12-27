import Link from "next/link";
import { resumoDoArtigo } from "@/lib/artigos";
import { contarSequencia, hojeIso } from "@/lib/estatisticas";
import { prisma } from "@/lib/prisma";
import {
  BarrasMarcaTexto,
  CalendarioDoMes,
  Colunas,
  duracao,
  FOLHA,
  INICIAIS_MES,
  nomeDoMes,
  Numeros,
} from "./comum";

/// Cor do tijolinho de cada artigo, pela origem dele.
const ORIGENS: Record<string, { rotulo: string; cor: string }> = {
  escrito: { rotulo: "Escrito por você", cor: "var(--acento)" },
  texto: { rotulo: "Texto colado", cor: "var(--grifo-forte)" },
  youtube: { rotulo: "YouTube", cor: "var(--margem-tinta)" },
};

/// Palavras por minuto de leitura, a mesma conta da aba Artigos.
const PALAVRAS_POR_MINUTO = 200;

const grifosDe = (markdown: string) =>
  [...markdown.matchAll(/==([^=\n]+?)==/g)].map((m) => m[1].trim()).filter(Boolean);

function Tijolo({ titulo, origem }: { titulo: string; origem: string }) {
  return (
    <span
      title={titulo}
      className="block h-[9px] w-[18px] rounded-[2px]"
      style={{ background: ORIGENS[origem]?.cor ?? "var(--fio-forte)" }}
    />
  );
}

function Legenda() {
  return (
    <p className="t-meta mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-tinta-2">
      Cada tijolinho é um artigo:
      {Object.entries(ORIGENS).map(([chave, { rotulo, cor }]) => (
        <span key={chave} className="flex items-center gap-1">
          <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: cor }} />
          {rotulo.toLowerCase()}
        </span>
      ))}
    </p>
  );
}

/// O painel dos artigos da aba Artigos: o mesmo caderno dos livros — números
/// do topo, calendário, lidos por mês —, e o que é só deles: as notas, de
/// onde vieram e as categorias.
export default async function PainelArtigos({ agora }: { agora: Date }) {
  const ano = agora.getFullYear();
  const mes = agora.getMonth();
  const inicioDoAno = new Date(ano, 0, 1);

  const [brutos, categorias, registrados] = await Promise.all([
    prisma.artigoAvulso.findMany({
      where: { estado: "pronto" },
      select: {
        id: true,
        titulo: true,
        conteudo: true,
        origem: true,
        duracao: true,
        progresso: true,
        lidoEm: true,
        nota: true,
        categoriaId: true,
        atualizadoEm: true,
      },
    }),
    prisma.categoriaArtigo.findMany({ select: { id: true, nome: true } }),
    prisma.diaLeituraArtigo.findMany({ orderBy: { date: "desc" }, take: 400 }),
  ]);

  if (brutos.length === 0) {
    return (
      <section className={`${FOLHA} mt-2`}>
        <h2 className="t-mao text-[22px]">nenhum artigo ainda</h2>
        <p className="t-meta mt-2 text-tinta-2">
          Escreva, cole um texto ou traga um vídeo do YouTube na aba{" "}
          <Link href="/artigos" className="text-acento underline underline-offset-2">
            Artigos
          </Link>
          . O painel deles aparece aqui.
        </p>
      </section>
    );
  }

  const artigos = brutos.map(({ conteudo, ...a }) => ({
    ...a,
    palavras: resumoDoArtigo(conteudo).palavras,
    grifos: grifosDe(conteudo),
  }));

  // ── Números do topo ────────────────────────────────────────────────────
  const lidos = artigos.filter((a) => a.lidoEm);
  const lendo = artigos.filter((a) => !a.lidoEm && a.progresso > 0.02);
  // Lido conta inteiro; o resto, pelo quanto rolou.
  const palavrasLidas = artigos.reduce(
    (soma, a) => soma + (a.lidoEm ? a.palavras : Math.round(a.progresso * a.palavras)),
    0,
  );
  const numeros: [string, string][] = [
    [String(artigos.length), "salvos"],
    [String(lendo.length), "lendo"],
    [String(lidos.length), "lidos"],
    [palavrasLidas.toLocaleString("pt-BR"), "palavras lidas"],
    [`~${duracao((palavrasLidas / PALAVRAS_POR_MINUTO) * 60)}`, "de leitura"],
  ];

  // ── Calendário do mês ──────────────────────────────────────────────────
  // Dia com leitura: o leitor salvou progresso nele, ou um artigo terminou.
  const terminadosNoDia = new Map<string, number>();
  for (const a of lidos) {
    const dia = hojeIso(a.lidoEm!);
    terminadosNoDia.set(dia, (terminadosNoDia.get(dia) ?? 0) + 1);
  }
  const dias = new Set([...registrados.map((d) => d.date), ...terminadosNoDia.keys()]);
  const sequencia = contarSequencia(dias);

  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const prefixo = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const doMes = Array.from({ length: diasNoMes }, (_, i) => {
    const data = `${prefixo}-${String(i + 1).padStart(2, "0")}`;
    return { leu: dias.has(data), terminados: terminadosNoDia.get(data) ?? 0 };
  });
  const diasLidos = doMes.filter((d) => d.leu).length;
  const terminadosNoMes = doMes.reduce((soma, d) => soma + d.terminados, 0);

  // ── Lidos por mês ──────────────────────────────────────────────────────
  const lidosNoAno = lidos
    .filter((a) => a.lidoEm! >= inicioDoAno)
    .sort((a, b) => a.lidoEm!.getTime() - b.lidoEm!.getTime());
  const porMes = Array.from({ length: mes + 1 }, (_, m) =>
    lidosNoAno.filter((a) => a.lidoEm!.getMonth() === m),
  );

  // ── Notas ──────────────────────────────────────────────────────────────
  const comNota = artigos.filter((a) => a.nota !== null);
  const porNota = Array.from({ length: 10 }, (_, i) => comNota.filter((a) => a.nota === i + 1));
  const media = comNota.length
    ? comNota.reduce((soma, a) => soma + (a.nota ?? 0), 0) / comNota.length
    : 0;
  const melhor = [...comNota].sort(
    (a, b) => (b.nota ?? 0) - (a.nota ?? 0) || b.atualizadoEm.getTime() - a.atualizadoEm.getTime(),
  )[0];

  // ── Grifos ─────────────────────────────────────────────────────────────
  const totalGrifos = artigos.reduce((soma, a) => soma + a.grifos.length, 0);
  // O artigo mexido por último que tem grifo, e o último grifo dele.
  const recente = [...artigos]
    .filter((a) => a.grifos.length > 0)
    .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime())[0];
  const maisGrifado = [...artigos].sort((a, b) => b.grifos.length - a.grifos.length)[0];

  // ── De onde vêm e categorias ───────────────────────────────────────────
  const origens = Object.entries(ORIGENS)
    .map(([chave, { rotulo }]): [string, number] => [
      rotulo,
      artigos.filter((a) => a.origem === chave).length,
    ])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  const segundosDeVideo = artigos.reduce(
    (soma, a) => soma + (a.origem === "youtube" ? (a.duracao ?? 0) : 0),
    0,
  );

  const nomeDaCategoria = new Map(categorias.map((c) => [c.id, c.nome]));
  const contagem = new Map<string, number>();
  for (const a of artigos) {
    const nome = (a.categoriaId && nomeDaCategoria.get(a.categoriaId)) || "sem categoria";
    contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  const porCategoria = [...contagem]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .slice(0, 6);

  return (
    <>
      <Numeros itens={numeros} />

      <div className="grid gap-4 md:grid-cols-2">
        {/* Calendário do mês: dia com artigo lido circulado de caneta. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">{nomeDoMes(ano, mes)}</h2>
          <p className="sr-only">
            Em {nomeDoMes(ano, mes)} você leu artigos em {diasLidos}{" "}
            {diasLidos === 1 ? "dia" : "dias"} e terminou {terminadosNoMes}.
          </p>
          <CalendarioDoMes
            ano={ano}
            mes={mes}
            hoje={agora.getDate()}
            dias={doMes.map(({ leu, terminados }) => ({
              marcado: leu,
              // Dia em que um artigo chegou ao fim: o círculo ganha fundo.
              forte: terminados > 0,
              titulo: terminados
                ? `${terminados} ${terminados === 1 ? "artigo terminado" : "artigos terminados"}`
                : leu
                  ? "leu artigo"
                  : undefined,
            }))}
          />
          {terminadosNoMes > 0 && (
            <p className="t-meta mt-1 text-tinta-2">
              {terminadosNoMes} {terminadosNoMes === 1 ? "terminado" : "terminados"} este mês
            </p>
          )}
          <p className="t-mao mt-2 text-[20px]">
            {sequencia >= 2
              ? `${sequencia} dias seguidos!`
              : sequencia === 1
                ? "começou a sequência!"
                : "bora ler um artigo hoje?"}
          </p>
        </section>

        {/* Artigos lidos por mês, empilhados como tijolinhos. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">lidos por mês</h2>
          <ul className="sr-only">
            {porMes.map((doMes, m) => (
              <li key={m}>
                {nomeDoMes(ano, m)}: {doMes.length} {doMes.length === 1 ? "artigo" : "artigos"}
              </li>
            ))}
          </ul>
          <Colunas
            colunas={porMes.map((doMes) =>
              doMes.map((a) => <Tijolo key={a.id} titulo={a.titulo} origem={a.origem} />),
            )}
            rotulos={INICIAIS_MES.slice(0, mes + 1)}
            marca={{ indice: mes, texto: "esse mês ↓" }}
          />
          <Legenda />
        </section>

        {/* As notas de 1 a 10: um tijolinho por artigo, em cima da nota. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">suas notas</h2>
          {comNota.length > 0 ? (
            <>
              <ul className="sr-only">
                {porNota.map((daNota, i) =>
                  daNota.length ? (
                    <li key={i}>
                      Nota {i + 1}: {daNota.length} {daNota.length === 1 ? "artigo" : "artigos"}
                    </li>
                  ) : null,
                )}
              </ul>
              <Colunas
                colunas={porNota.map((daNota) =>
                  daNota.map((a) => <Tijolo key={a.id} titulo={a.titulo} origem={a.origem} />),
                )}
                rotulos={porNota.map((_, i) => String(i + 1))}
              />
              <p className="t-meta mt-2 text-tinta-2">
                média{" "}
                <span className="text-[17px] font-extrabold text-tinta tabular-nums">
                  {media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}
                </span>{" "}
                · {comNota.length} de {artigos.length} com nota
              </p>
              {melhor && (
                <p className="t-mao mt-1 max-w-full truncate text-[18px]">
                  o melhor: {melhor.titulo} ({melhor.nota}/10)
                </p>
              )}
            </>
          ) : (
            <p className="t-meta mt-2 text-tinta-2">
              Nenhum artigo com nota ainda. Dá para dar de 1 a 10 na ficha do
              artigo, na aba Artigos.
            </p>
          )}
        </section>

        {/* Um grifo dos artigos, com o marca-texto de volta em cima. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">seus grifos</h2>
          {recente ? (
            <>
              <blockquote className="mt-2 line-clamp-4 text-[13px] leading-relaxed text-tinta">
                <span className="marca-texto mx-0 box-decoration-clone px-1">
                  {recente.grifos[recente.grifos.length - 1]}
                </span>
              </blockquote>
              <p className="t-meta mt-1.5 truncate text-tinta-2">{recente.titulo}</p>
            </>
          ) : (
            <p className="t-meta mt-2 text-tinta-2">
              Nenhum grifo nos artigos ainda. Lendo um artigo, selecione um
              trecho para grifar.
            </p>
          )}
          <p className="t-meta mt-3 text-tinta-2">
            <span className="text-[17px] font-extrabold text-tinta tabular-nums">
              {totalGrifos}
            </span>{" "}
            {totalGrifos === 1 ? "grifo" : "grifos"}
          </p>
          {maisGrifado && maisGrifado.grifos.length > 1 && (
            <p className="t-mao mt-1 max-w-full truncate text-[18px]">
              mais grifado: {maisGrifado.titulo}
            </p>
          )}
        </section>

        {/* De onde os artigos vieram, em passadas de marca-texto. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">de onde vêm</h2>
          <BarrasMarcaTexto itens={origens} unidade={["artigo", "artigos"]} />
          {segundosDeVideo > 0 && (
            <p className="t-meta mt-3 text-tinta-2">
              {duracao(segundosDeVideo)} de vídeo viraram texto.
            </p>
          )}
        </section>

        {/* As categorias da aba Artigos. */}
        <section className={FOLHA}>
          <h2 className="t-mao text-[22px]">por categoria</h2>
          <BarrasMarcaTexto itens={porCategoria} unidade={["artigo", "artigos"]} />
          <p className="t-meta mt-3 text-tinta-2">Pelas categorias da aba Artigos.</p>
        </section>
      </div>
    </>
  );
}
