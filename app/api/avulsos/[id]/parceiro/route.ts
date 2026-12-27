import { NextResponse } from "next/server";
import { z } from "zod";
import { perguntar } from "@/lib/parceiro";
import { prisma } from "@/lib/prisma";

// O Claude Code roda como processo filho: precisa do runtime do Node.
export const runtime = "nodejs";

/// O artigo vai inteiro na instrução, lido de novo a cada pergunta: pega o
/// que a pessoa editou, e não se acumula na conversa como iria numa
/// mensagem.
const SISTEMA_ARTIGO = `Você é o parceiro de leitura do Eslen Books: um amigo que leu o mesmo artigo e conversa sobre ele.

Como responder:
- Português do Brasil, tom casual e direto, como quem conversa no intervalo da leitura.
- Curto por padrão: um ou dois parágrafos. Vá além só quando pedirem.
- O artigo inteiro está abaixo. Responda a partir dele; quando a resposta estiver no texto, cite a frase entre aspas.
- Pode ir além do artigo — contexto, exemplos, contrapontos —, mas deixe claro o que é do artigo e o que é seu.
- Pode usar **negrito** e listas curtas; nada de títulos.`;

const SOBRE_VIDEO = `- O artigo foi escrito a partir de um vídeo do YouTube, e a transcrição dele também está abaixo, com o momento de cada trecho ("[12:34]"). Ela tem o que o artigo deixou de fora: use quando ajudar. Ao citar algo do vídeo, diga o momento — "(aos 12:34)" — para a pessoa poder ir lá ver.`;

const SOBRE_TEXTO = `- O artigo foi reescrito a partir de um texto colado, que também está abaixo. Use o original quando ele tiver o que o artigo deixou de fora.`;

async function carregar(id: string) {
  return prisma.artigoAvulso.findUnique({
    where: { id },
    select: {
      titulo: true,
      resumo: true,
      conteudo: true,
      origem: true,
      original: true,
      autor: true,
      estado: true,
      parceiroSessao: true,
    },
  });
}

function montarSistema(a: NonNullable<Awaited<ReturnType<typeof carregar>>>) {
  // Vídeo de horas passa de 300 mil caracteres: vai o começo, e o parceiro
  // sabe que é só o começo.
  const LIMITE = 150_000;
  const cortado = (a.original?.length ?? 0) > LIMITE;
  const original = a.original?.trim()
    ? a.original.slice(0, LIMITE) + (cortado ? "\n[… a transcrição continua, mas foi cortada aqui]" : "")
    : null;
  const partes = [
    SISTEMA_ARTIGO,
    original && a.origem === "youtube" ? SOBRE_VIDEO : "",
    original && a.origem === "texto" ? SOBRE_TEXTO : "",
    `Artigo: ${a.titulo}${a.resumo ? `\n${a.resumo}` : ""}\n"""\n${a.conteudo.slice(0, 80_000)}\n"""`,
    original
      ? a.origem === "youtube"
        ? `Transcrição do vídeo${a.autor ? ` (canal ${a.autor})` : ""}:\n"""\n${original}\n"""`
        : `Texto original:\n"""\n${original}\n"""`
      : "",
  ];
  return partes.filter(Boolean).join("\n\n");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const mensagens = await prisma.mensagemArtigo.findMany({
    where: { artigoId: id },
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
    prisma.mensagemArtigo.deleteMany({ where: { artigoId: id } }),
    prisma.artigoAvulso.updateMany({ where: { id }, data: { parceiroSessao: null } }),
  ]);
  return NextResponse.json({ ok: true });
}

const schema = z.object({
  pergunta: z.string().trim().min(1).max(4000),
  /// "seção “Por que dormimos”, 40% do artigo"…
  onde: z.string().trim().max(200),
  trecho: z.string().trim().max(3000).nullish(),
});

/// Faz a pergunta e devolve a resposta aos pedaços, em eventos SSE, como a
/// do livro: `{"t": "…"}` para cada pedaço, `{"fim": true}` ou
/// `{"erro": "…"}` no fim.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Pergunta inválida." }, { status: 400 });
  }

  const { id } = await params;
  const artigo = await carregar(id);
  if (!artigo) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  if (artigo.estado !== "pronto") {
    return NextResponse.json({ erro: "O artigo ainda não está pronto." }, { status: 409 });
  }

  const { pergunta, onde, trecho } = dados.data;
  const minha = await prisma.mensagemArtigo.create({
    data: {
      artigoId: id,
      papel: "voce",
      texto: pergunta,
      contexto: trecho ? `“${trecho.slice(0, 280)}”` : onde || null,
    },
  });

  const prompt = [
    onde ? `Onde estou: ${onde}` : "",
    trecho ? `Trecho que selecionei:\n"""\n${trecho}\n"""` : "",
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
        artigo.parceiroSessao,
        (pedaco) => enviar({ t: pedaco }),
        request.signal,
        null,
        montarSistema(artigo),
      );

      if (resultado.texto) {
        await prisma.mensagemArtigo.create({
          data: { artigoId: id, papel: "parceiro", texto: resultado.texto },
        });
      } else {
        await prisma.mensagemArtigo.delete({ where: { id: minha.id } }).catch(() => {});
      }
      if (
        resultado.texto &&
        resultado.sessao &&
        resultado.sessao !== artigo.parceiroSessao
      ) {
        await prisma.artigoAvulso.update({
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
