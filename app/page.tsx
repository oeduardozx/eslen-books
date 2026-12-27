import AdicionarLivros from "@/app/componentes/AdicionarLivros";
import Busca from "@/app/componentes/Busca";
import Mesa from "@/app/componentes/Mesa";
import Topo from "@/app/componentes/Topo";
import { prisma } from "@/lib/prisma";
import { haQuanto } from "@/lib/tempo";
import type { Prisma } from "@/lib/generated/prisma/client";

export const metadata = { title: "Biblioteca" };

// A biblioteca lê o banco a cada acesso. Sem isto o Next prerenderiza a página
// no build e a lista de livros nasce congelada em produção.
export const dynamic = "force-dynamic";

/// "minha" é o padrão: a ordem que a pessoa monta arrastando as capas.
const ORDENS: Record<string, Prisma.BookOrderByWithRelationInput[]> = {
  minha: [{ ordem: "asc" }, { addedAt: "desc" }],
  recentes: [{ lastReadAt: "desc" }, { addedAt: "desc" }],
  adicionados: [{ addedAt: "desc" }],
  titulo: [{ title: "asc" }],
  autor: [{ author: "asc" }, { title: "asc" }],
  progresso: [{ percent: "desc" }],
};

/// O filtro de cada aba. "Lendo" segue o que a grade mostra — começado e
/// não terminado — e também o que foi marcado à mão como "Lendo", mesmo sem
/// progresso ainda.
function situacao(status: string | undefined): Prisma.BookWhereInput {
  if (status === "favoritos") return { favorite: true };
  if (status === "lendo") {
    return {
      OR: [
        { status: "lendo" },
        { AND: [{ status: { not: "lido" } }, { percent: { gt: 0 } }] },
      ],
    };
  }
  return status ? { status } : {};
}

type Busca = {
  q?: string;
  formato?: string;
  status?: string;
  tag?: string;
  ordem?: string;
};

export default async function BibliotecaPage({
  searchParams,
}: {
  searchParams: Promise<Busca>;
}) {
  const { q, formato, status, tag, ordem } = await searchParams;

  // Tudo menos a situação. As contagens das abas partem daqui: numa busca,
  // "Lidos 3" quer dizer três lidos entre os que a busca achou.
  const busca: Prisma.BookWhereInput = {
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { author: { contains: q } },
            { publisher: { contains: q } },
          ],
        }
      : {}),
    ...(formato === "EPUB" || formato === "PDF" ? { format: formato } : {}),
    ...(tag ? { tags: { some: { tag: { name: tag } } } } : {}),
  };
  const where: Prisma.BookWhereInput = { AND: [busca, situacao(status)] };

  const [
    livros,
    total,
    notasPorLivro,
    ordemDeEntrada,
    todos,
    lendo,
    lidos,
    favoritos,
    categorias,
    ajustes,
  ] = await Promise.all([
    prisma.book.findMany({
      where,
      orderBy: ORDENS[ordem ?? "minha"] ?? ORDENS.minha,
      include: {
        tags: { include: { tag: true } },
        _count: { select: { highlights: true } },
      },
    }),
    prisma.book.count(),
    // Nota é grifo com texto escrito. Contado à parte porque o `_count`
    // acima já está ocupado com o total de grifos.
    prisma.highlight.groupBy({
      by: ["bookId"],
      where: { AND: [{ note: { not: null } }, { note: { not: "" } }] },
      _count: { _all: true },
    }),
    // O número da ficha é a ordem de chegada no acervo inteiro, não a
    // posição na lista filtrada — senão o mesmo livro mudaria de número a
    // cada filtro.
    prisma.book.findMany({
      orderBy: [{ addedAt: "asc" }, { id: "asc" }],
      select: { id: true, fluidoDe: true },
    }),
    prisma.book.count({ where: busca }),
    prisma.book.count({ where: { AND: [busca, situacao("lendo")] } }),
    prisma.book.count({ where: { AND: [busca, situacao("lido")] } }),
    prisma.book.count({ where: { AND: [busca, situacao("favoritos")] } }),
    prisma.categoria.findMany({
      orderBy: [{ ordem: "asc" }, { criadaEm: "asc" }],
      select: { id: true, nome: true, ordem: true },
    }),
    prisma.setting.findUnique({ where: { id: 1 }, select: { nomeSemCategoria: true } }),
  ]);

  const notas = new Map(notasPorLivro.map((n) => [n.bookId, n._count._all]));
  const tombos = new Map(ordemDeEntrada.map((l, i) => [l.id, i + 1]));
  // O e-book de cada PDF, pelo acervo inteiro: com filtro, o e-book pode não
  // estar na lista e o PDF ainda tem de saber dele.
  const ebooks = new Map(
    ordemDeEntrada.filter((l) => l.fluidoDe).map((l) => [l.fluidoDe!, l.id]),
  );
  const agora = new Date();

  // O painel abre no último livro lido, seja qual for a ordem da grade: é o
  // "retomar" que resolve o "perdia onde tinha parado".
  const ultimoLido = livros.reduce<(typeof livros)[number] | null>(
    (melhor, l) =>
      l.lastReadAt && (!melhor?.lastReadAt || l.lastReadAt > melhor.lastReadAt)
        ? l
        : melhor,
    null,
  );

  // Arrastar só faz sentido vendo a biblioteca inteira na ordem própria:
  // com filtro ou outra ordenação, "pôr antes deste" não quer dizer nada.
  const podeArrastar =
    (ordem ?? "minha") === "minha" && !q && !status && !formato && !tag;

  return (
    <div className="min-h-dvh">
      <Topo
        ativo="biblioteca"
        acoes={
          <>
            {total > 0 && <Busca />}
            {/* O arrastar-e-soltar é registrado por este componente, então
                ele precisa existir também quando a biblioteca está vazia. */}
            <AdicionarLivros />
          </>
        }
      />

      {total === 0 ? (
        <main className="entrada mx-auto max-w-md px-6 py-24 text-center">
          <h1 className="t-mao text-[34px]">sua estante tá vazia</h1>
          <p className="t-corpo mt-4 text-tinta-2">
            Arraste um EPUB ou PDF para qualquer lugar da página, ou use o
            botão de mais lá em cima.
          </p>
        </main>
      ) : (
        <Mesa
          chave={`${status ?? ""}|${q ?? ""}|${ordem ?? ""}`}
          contagens={{ "": todos, lendo, lido: lidos, favoritos }}
          categorias={categorias}
          nomeSemCategoria={ajustes?.nomeSemCategoria ?? null}
          podeArrastar={podeArrastar}
          inicial={ultimoLido?.id ?? null}
          livros={livros.map((livro) => ({
            ordem: livro.ordem,
            categoriaId: livro.categoriaId,
            id: livro.id,
            title: livro.title,
            author: livro.author,
            publisher: livro.publisher,
            publishedAt: livro.publishedAt,
            isbn: livro.isbn,
            language: livro.language,
            description: livro.description,
            rating: livro.rating,
            format: livro.format,
            temCapa: Boolean(livro.coverPath),
            percent: livro.percent,
            status: livro.status,
            favorite: livro.favorite,
            tombo: tombos.get(livro.id) ?? 0,
            totalPages: livro.totalPages,
            location: livro.location,
            tags: livro.tags.map((t) => t.tag.name),
            grifos: livro._count.highlights,
            notas: notas.get(livro.id) ?? 0,
            ultimaLeitura: haQuanto(livro.lastReadAt, agora),
            ebookId: ebooks.get(livro.id) ?? null,
            fluidoDe: livro.fluidoDe,
          }))}
        />
      )}
    </div>
  );
}
