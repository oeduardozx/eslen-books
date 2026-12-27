import { NextResponse } from "next/server";
import { contarPalavras } from "@/lib/artigos";
import { marcarInterrompidos, parcial } from "@/lib/artigos-avulsos";
import { prisma } from "@/lib/prisma";

/// Como vão os artigos em geração. `?ids=a,b` para a grade (só o número de
/// palavras); `?ids=a&texto=1` para a página do artigo, que mostra o texto
/// sendo escrito.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 50);
  const comTexto = url.searchParams.get("texto") === "1";

  await marcarInterrompidos();
  const artigos = await prisma.artigoAvulso.findMany({
    where: { id: { in: ids } },
    select: { id: true, estado: true, erro: true },
  });

  return NextResponse.json(
    artigos.map((a) => {
      const p = a.estado === "gerando" ? parcial(a.id) : null;
      return {
        id: a.id,
        estado: a.estado,
        erro: a.erro,
        naFila: p?.naFila ?? false,
        palavras: p ? contarPalavras(p.texto) : 0,
        ...(comTexto ? { texto: p?.texto ?? "" } : {}),
      };
    }),
  );
}
