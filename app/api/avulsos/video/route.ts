import { NextResponse } from "next/server";
import { idDoVideo } from "@/lib/youtube";

/// Prévia do vídeo colado, antes de pedir o artigo: título e canal pelo
/// oEmbed do YouTube, que é rápido e não precisa de chave.
export async function GET(request: Request) {
  const id = idDoVideo(new URL(request.url).searchParams.get("url") ?? "");
  if (!id) return NextResponse.json({ erro: "Link inválido." }, { status: 400 });
  try {
    const endereco = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${endereco}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      return NextResponse.json({ erro: "Não achei esse vídeo." }, { status: 404 });
    }
    const dados = (await r.json()) as { title?: string; author_name?: string };
    return NextResponse.json({ id, titulo: dados.title ?? "", canal: dados.author_name ?? "" });
  } catch {
    return NextResponse.json({ id, titulo: "", canal: "" });
  }
}
