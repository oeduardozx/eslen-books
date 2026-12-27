import Link from "next/link";
import { BookMarked, ChartNoAxesColumn, Languages, Newspaper } from "lucide-react";
import Assinatura from "./Assinatura";
import TemaApp from "./TemaApp";

const ITENS = [
  { rotulo: "Biblioteca", href: "/", chave: "biblioteca", icone: BookMarked },
  { rotulo: "Artigos", href: "/artigos", chave: "artigos", icone: Newspaper },
  { rotulo: "Traduzir", href: "/traduzir", chave: "traduzir", icone: Languages },
  { rotulo: "Painel", href: "/painel", chave: "painel", icone: ChartNoAxesColumn },
] as const;

/// A barra do topo: branca, lisa, por cima da folha pautada — como a capa
/// dura do caderno. A seção ativa ganha um sublinhado à mão.
///
/// No celular as seções descem para uma barra embaixo, ao alcance do
/// polegar, como nos apps; em cima ficam a marca e as ações.
export default function Topo({
  ativo,
  acoes,
}: {
  ativo: (typeof ITENS)[number]["chave"];
  /// Busca e botão de adicionar, só onde fazem sentido.
  acoes?: React.ReactNode;
}) {
  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-fio-areia bg-areia px-4 sm:gap-10 sm:px-6">
        <Link href="/" className="shrink-0">
          <Assinatura />
        </Link>

        <nav aria-label="Seções" className="hidden sm:block">
          <ul className="flex items-center gap-7">
            {ITENS.map((item) => {
              const estaAtivo = ativo === item.chave;
              return (
                <li key={item.chave}>
                  <Link
                    href={item.href}
                    aria-current={estaAtivo ? "page" : undefined}
                    className={`text-[13px] transition-colors ${
                      estaAtivo
                        ? "sublinhado-mao font-semibold text-tinta"
                        : "text-tinta-2 hover:text-tinta"
                    }`}
                  >
                    {item.rotulo}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          {acoes}
          <TemaApp />
        </div>
      </header>

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-fio-areia bg-areia pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <ul className="grid grid-cols-4">
          {ITENS.map((item) => {
            const estaAtivo = ativo === item.chave;
            const Icone = item.icone;
            return (
              <li key={item.chave}>
                <Link
                  href={item.href}
                  aria-current={estaAtivo ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-1 text-[11px] ${
                    estaAtivo ? "font-semibold text-acento" : "text-tinta-2"
                  }`}
                >
                  <Icone className="size-5" aria-hidden="true" />
                  {item.rotulo}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
