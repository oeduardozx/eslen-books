import Link from "next/link";
import Topo from "@/app/componentes/Topo";
import { prisma } from "@/lib/prisma";
import PainelArtigos from "./PainelArtigos";
import PainelLivros from "./PainelLivros";

export const metadata = { title: "Painel" };

// Lê o banco a cada acesso, como a biblioteca.
export const dynamic = "force-dynamic";

/// O painel da leitura, em duas abas: livros e artigos.
export default async function PainelPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { de } = await searchParams;
  const aba = de === "artigos" ? "artigos" : "livros";
  const agora = new Date();

  const [livros, artigos] = await Promise.all([
    prisma.book.count(),
    prisma.artigoAvulso.count({ where: { estado: "pronto" } }),
  ]);
  const abas = [
    { valor: "livros", rotulo: "Livros", n: livros, href: "/painel" },
    { valor: "artigos", rotulo: "Artigos", n: artigos, href: "/painel?de=artigos" },
  ];

  return (
    <div className="min-h-dvh">
      <Topo ativo="painel" />

      <main className="margem min-h-[calc(100dvh-4rem)] pt-5 pr-4 pb-24 pl-9 sm:py-6 sm:pr-8 sm:pl-12">
        <div className="entrada max-w-4xl">
          <h1 className="sr-only">Painel</h1>
          <p aria-hidden="true" className="t-mao text-[28px]">
            sua leitura em {agora.getFullYear()} ↓
          </p>

          <nav aria-label="Painel de" className="mt-2 mb-3 flex items-center gap-6">
            {abas.map((a) => (
              <Link
                key={a.valor}
                href={a.href}
                aria-current={aba === a.valor ? "page" : undefined}
                className={`text-[13px] transition-colors ${
                  aba === a.valor
                    ? "marca-texto font-semibold text-tinta"
                    : "text-tinta-2 hover:text-tinta"
                }`}
              >
                {a.rotulo}
                <span className="ml-1 text-[11px] font-medium text-tinta-2 tabular-nums">
                  {a.n}
                </span>
              </Link>
            ))}
          </nav>

          {aba === "artigos" ? <PainelArtigos agora={agora} /> : <PainelLivros agora={agora} />}
        </div>
      </main>
    </div>
  );
}
