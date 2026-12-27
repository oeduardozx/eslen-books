import type { ReactNode } from "react";

/// Peças do painel que servem aos livros e aos artigos.

export const INICIAIS_SEMANA = ["d", "s", "t", "q", "q", "s", "s"];
export const INICIAIS_MES = "jfmamjjasond".split("");

/// Folha solta presa no caderno: a mesma borda tracejada do painel da mesa.
export const FOLHA =
  "rounded-[10px] border-[1.5px] border-dashed border-fio-forte/60 bg-papel-cartao p-4";

/// "2 h 15 min", "40 min", "0 min".
export function duracao(segundos: number) {
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}

export function nomeDoMes(ano: number, mes: number) {
  return new Date(ano, mes, 1).toLocaleDateString("pt-BR", { month: "long" });
}

/// Os números do topo: valor grande, rótulo miúdo ao lado.
export function Numeros({ itens }: { itens: [string, string][] }) {
  return (
    <dl className="mt-1 mb-6 flex flex-wrap items-baseline gap-x-7 gap-y-2">
      {itens.map(([valor, rotulo]) => (
        <div key={rotulo} className="flex items-baseline gap-1.5">
          <dt className="t-meta order-last text-tinta-2">{rotulo}</dt>
          <dd className="text-[22px] font-extrabold text-tinta tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export type DiaDoCalendario = {
  marcado: boolean;
  /// Dia de leitura de verdade: o círculo ganha fundo.
  forte?: boolean;
  titulo?: string;
};

/// O mês em grade, com os dias de leitura circulados de caneta. Só
/// desenho: a descrição para leitor de tela fica com quem usa.
export function CalendarioDoMes({
  ano,
  mes,
  hoje,
  dias,
}: {
  ano: number;
  mes: number;
  hoje: number;
  dias: DiaDoCalendario[];
}) {
  const recuo = new Date(ano, mes, 1).getDay();
  return (
    <div
      aria-hidden="true"
      className="mt-2 grid grid-cols-7 text-center text-[11px] text-tinta-2"
    >
      {INICIAIS_SEMANA.map((d, i) => (
        <span key={i} className="h-6 leading-6">
          {d}
        </span>
      ))}
      {Array.from({ length: recuo }, (_, i) => (
        <span key={`recuo-${i}`} />
      ))}
      {dias.map(({ marcado, forte, titulo }, i) => {
        const dia = i + 1;
        const eHoje = dia === hoje;
        return (
          <span
            key={dia}
            title={titulo}
            className={`h-8 leading-8 tabular-nums ${
              marcado
                ? eHoje
                  ? "circulo-mao cheio font-bold text-white"
                  : `circulo-mao font-semibold text-tinta ${forte ? "longo" : ""}`
                : eHoje
                  ? "circulo-mao pontilhado font-semibold text-tinta"
                  : ""
            }`}
          >
            {dia}
          </span>
        );
      })}
    </div>
  );
}

/// Colunas de tijolinhos empilhados sobre uma linha de base, cada coluna
/// com seu rótulo embaixo: livros por mês, artigos por nota. Só desenho.
export function Colunas({
  colunas,
  rotulos,
  marca,
}: {
  colunas: ReactNode[][];
  rotulos: string[];
  /// Uma anotação à mão em cima de uma coluna ("esse mês ↓").
  marca?: { indice: number; texto: string };
}) {
  return (
    <div aria-hidden="true">
      <div className="mt-2 flex min-h-32 items-end gap-[9px] border-b-[1.5px] border-fio-forte pt-8 pl-0.5">
        {colunas.map((tijolos, i) => (
          <div key={i} className="relative flex w-[18px] flex-col-reverse gap-[2px]">
            {tijolos}
            {marca?.indice === i && (
              <span
                className={`t-mao absolute bottom-full mb-1 text-[16px] whitespace-nowrap ${
                  i === 0 ? "left-0" : "left-1/2 -translate-x-1/2"
                }`}
              >
                {marca.texto}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[9px] pl-0.5 text-[11px] text-tinta-2">
        {rotulos.map((r, i) => (
          <span key={i} className="w-[18px] text-center tabular-nums">
            {r}
          </span>
        ))}
      </div>
    </div>
  );
}

/// Barras em passada de marca-texto, com o nome ao lado: do que é feita a
/// leitura.
export function BarrasMarcaTexto({
  itens,
  unidade,
}: {
  itens: [string, number][];
  unidade: [string, string];
}) {
  const maior = Math.max(1, ...itens.map(([, n]) => n));
  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-2 text-[12px]">
      {itens.map(([nome, n]) => (
        <div key={nome} className="contents">
          <dt className="max-w-36 truncate text-tinta">{nome}</dt>
          <dd className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="block h-3.5 rounded-[3px_9px_4px_10px/8px_3px_9px_4px] bg-acento/20"
              style={{ width: `${Math.max(8, (n / maior) * 100)}%` }}
            />
            <span className="text-[11px] text-tinta-2 tabular-nums">
              {n}
              <span className="sr-only"> {n === 1 ? unidade[0] : unidade[1]}</span>
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
