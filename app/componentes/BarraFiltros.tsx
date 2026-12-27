"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/// Rótulo visível e o valor que vai para a URL.
///
/// Cada aba leva a contagem ao lado: sozinhas, duas abas eram um liga/
/// desliga; com o número, a barra diz quanto você já leu antes de clicar.
/// "Não lido" continua fora — é o que sobra, e a grade já mostra.
const SITUACOES: [string, string][] = [
  ["", "Todos"],
  ["lendo", "Lendo"],
  ["lido", "Lidos"],
  ["favoritos", "Favoritos"],
];

const ORDENS: Record<string, string> = {
  minha: "Minha ordem",
  recentes: "Recentes",
  adicionados: "Adicionados",
  titulo: "Título",
  autor: "Autor",
  progresso: "Progresso",
};

/// Filtros de situação e ordenação, logo acima da grade. A busca subiu para
/// a barra do topo.
///
/// O ativo leva uma passada de marca-texto azul, como se escolhe uma opção
/// riscando no caderno.
export default function BarraFiltros({
  contagens,
}: {
  contagens: Record<string, number>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function navegar(mudancas: Record<string, string | null>) {
    const novos = new URLSearchParams(params.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor) novos.set(chave, valor);
      else novos.delete(chave);
    }
    const consulta = novos.toString();
    router.push(consulta ? `${pathname}?${consulta}` : pathname);
  }

  const status = params.get("status") ?? "";

  return (
    <div className="onda-baixo mb-6 flex items-center gap-4 overflow-x-auto pb-4 whitespace-nowrap [scrollbar-width:none] sm:gap-6">
      {SITUACOES.map(([valor, rotulo]) => (
        <button
          key={rotulo}
          type="button"
          aria-pressed={status === valor}
          onClick={() => navegar({ status: valor })}
          className={`text-[13px] transition-colors ${
            status === valor
              ? "marca-texto font-semibold text-tinta"
              : "text-tinta-2 hover:text-tinta"
          }`}
        >
          {rotulo}
          <span className="ml-1 text-[11px] font-medium text-tinta-2 tabular-nums">
            {contagens[valor] ?? 0}
          </span>
        </button>
      ))}

      {/* Sem ordenação a biblioteca fica presa numa ordem só. O Value mostra
          o valor cru, daí o mapa de rótulos. */}
      <div className="ml-auto">
        <Select
          value={params.get("ordem") ?? "minha"}
          onValueChange={(v) => navegar({ ordem: v === "minha" ? null : v })}
        >
          <SelectTrigger
            size="sm"
            aria-label="Ordenar"
            className="text-[12px] text-tinta-2"
          >
            <SelectValue>{(v) => ORDENS[String(v)] ?? "Minha ordem"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ORDENS).map(([v, rotulo]) => (
              <SelectItem key={v} value={v}>
                {rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
