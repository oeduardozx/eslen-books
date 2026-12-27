import { NextResponse } from "next/server";
import { z } from "zod";
import { escolherParte, estadoDoProfessor, falar, recomecar } from "@/lib/professor";
import { prisma } from "@/lib/prisma";

// O Claude Code roda como processo filho: precisa do runtime do Node.
export const runtime = "nodejs";

/// O professor do livro (lib/professor.ts).
///
/// GET: a conversa, as partes do livro e a que ela está estudando. Abrir
/// já cria o professor e começa a escrever o guia de ensino do livro.
/// POST: uma fala do professor, aos pedaços em SSE — `{"t": "…"}` por
/// pedaço, `{"fim": true}` ou `{"erro": "…"}` no fim.
/// PATCH: trocar a parte que ela está estudando.
/// DELETE: recomeçar a conversa.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await prisma.book.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }
  return NextResponse.json(await estadoDoProfessor(id));
}

const fala = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("comecar") }),
  z.object({ tipo: z.literal("mensagem"), texto: z.string().trim().min(1).max(8000) }),
]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = fala.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const { id } = await params;

  const codificador = new TextEncoder();
  const corpo = new ReadableStream({
    async start(controle) {
      const enviar = (dado: object) =>
        controle.enqueue(codificador.encode(`data: ${JSON.stringify(dado)}\n\n`));
      try {
        await falar(id, dados.data, (pedaco) => enviar({ t: pedaco }), request.signal);
        enviar({ fim: true });
      } catch (e) {
        enviar({ erro: e instanceof Error ? e.message : "O professor não respondeu." });
      } finally {
        controle.close();
      }
    },
  });
  return new Response(corpo, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = z.object({ parte: z.number().int().min(0) }).safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const { id } = await params;
  try {
    await escolherParte(id, dados.data.parte);
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "Não deu." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await recomecar(id);
  return NextResponse.json({ ok: true });
}
