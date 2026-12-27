import { NextResponse } from "next/server";
import { z } from "zod";
import { perguntar } from "@/lib/parceiro";
import { prisma } from "@/lib/prisma";

// O Claude Code roda como processo filho: precisa do runtime do Node.
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const mensagens = await prisma.mensagemParceiro.findMany({
    where: { bookId: id },
    orderBy: { createdAt: "asc" },
    select: { id: true, papel: true, texto: true, contexto: true, createdAt: true },
  });
  return NextResponse.json(mensagens);
}

/// Começar a conversa do zero: apaga as mensagens e esquece a sessão.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.$transaction([
    prisma.mensagemParceiro.deleteMany({ where: { bookId: id } }),
    prisma.book.updateMany({ where: { id }, data: { parceiroSessao: null } }),
  ]);
  return NextResponse.json({ ok: true });
}

const schema = z.object({
  pergunta: z.string().trim().min(1).max(4000),
  /// "pág. 12", "38% do livro"…
  onde: z.string().trim().max(120),
  trecho: z.string().trim().max(3000).nullish(),
  textoDaPagina: z.string().max(12000).nullish(),
  /// Foto da página em base64 (sem o prefixo `data:`), para livro escaneado.
  /// Até ~6 MB de imagem.
  foto: z
    .object({
      dados: z.string().min(100).max(8_000_000).regex(/^[A-Za-z0-9+/=]+$/),
      tipo: z.enum(["image/jpeg", "image/png"]),
    })
    .nullish(),
});

/// Faz a pergunta e devolve a resposta aos pedaços, em eventos SSE:
/// `{"t": "…"}` para cada pedaço, `{"fim": true}` ou `{"erro": "…"}` no fim.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Pergunta inválida." }, { status: 400 });
  }

  const { id } = await params;
  const livro = await prisma.book.findUnique({
    where: { id },
    select: { title: true, author: true, parceiroSessao: true },
  });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const { pergunta, onde, trecho, textoDaPagina, foto } = dados.data;
  const contexto = trecho
    ? `“${trecho.slice(0, 280)}”`
    : foto
      ? `foto da ${onde}`
      : onde;

  const minha = await prisma.mensagemParceiro.create({
    data: { bookId: id, papel: "voce", texto: pergunta, contexto },
  });

  // O contexto vai a cada pergunta, não só na primeira: a pessoa avança no
  // livro entre uma pergunta e outra.
  const prompt = [
    `Livro: ${livro.title}${livro.author ? ` — ${livro.author}` : ""}`,
    `Onde estou: ${onde}`,
    trecho ? `Trecho que selecionei:\n"""\n${trecho}\n"""` : "",
    foto
      ? "Anexei uma foto da página em que estou. Leia o texto por ela — o texto extraído do arquivo pode estar vazio ou embaralhado."
      : "",
    textoDaPagina ? `Texto da página:\n"""\n${textoDaPagina}\n"""` : "",
    `Minha pergunta: ${pergunta}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const codificador = new TextEncoder();
  const corpo = new ReadableStream({
    async start(controle) {
      const enviar = (dado: object) =>
        controle.enqueue(codificador.encode(`data: ${JSON.stringify(dado)}\n\n`));

      const resultado = await perguntar(
        prompt,
        livro.parceiroSessao,
        (pedaco) => enviar({ t: pedaco }),
        request.signal,
        foto,
      );

      if (resultado.texto) {
        await prisma.mensagemParceiro.create({
          data: { bookId: id, papel: "parceiro", texto: resultado.texto },
        });
      } else {
        // Pergunta sem resposta não fica no histórico: ao reabrir, ela
        // apareceria solta, sem o erro que explicava o porquê.
        await prisma.mensagemParceiro
          .delete({ where: { id: minha.id } })
          .catch(() => {});
      }
      // Só guarda a sessão de uma conversa que aconteceu: uma que falhou no
      // login, por exemplo, não existe no disco para ser retomada.
      if (
        resultado.texto &&
        resultado.sessao &&
        resultado.sessao !== livro.parceiroSessao
      ) {
        await prisma.book.update({
          where: { id },
          data: { parceiroSessao: resultado.sessao },
        });
      }

      enviar(resultado.erro && !resultado.texto ? { erro: resultado.erro } : { fim: true });
      controle.close();
    },
  });

  return new Response(corpo, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
