import Topo from "@/app/componentes/Topo";
import { prisma } from "@/lib/prisma";
import { haQuanto } from "@/lib/tempo";
import { marcarInterrompidas } from "@/lib/traducoes";
import MesaTraducoes, { type TraducaoMesa } from "./MesaTraducoes";

export const metadata = { title: "Traduzir" };
export const dynamic = "force-dynamic";

/// A aba Traduzir: solta um PDF em inglês e a IA devolve outro PDF, em
/// português. Quem traduz é o trabalhador em segundo plano
/// (`scripts/traduzir-pdfs.mjs`); a página só manda e acompanha.
export default async function TraduzirPage() {
  await marcarInterrompidas();
  const traducoes = await prisma.traducao.findMany({ orderBy: { criadoEm: "desc" } });
  const agora = new Date();

  const lista: TraducaoMesa[] = traducoes.map((t) => ({
    id: t.id,
    nome: t.nome,
    titulo: t.titulo,
    paginas: t.paginas,
    feitas: t.feitas,
    estado: t.estado as TraducaoMesa["estado"],
    erro: t.erro,
    quando: haQuanto(t.criadoEm, agora) ?? "",
  }));

  return (
    <div className="min-h-dvh">
      <Topo ativo="traduzir" />
      <main className="margem min-h-[calc(100dvh-4rem)] pt-6 pr-4 pb-24 pl-9 sm:py-8 sm:pr-8 sm:pl-12">
        <MesaTraducoes traducoes={lista} />
      </main>
    </div>
  );
}
