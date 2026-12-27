import { NextResponse } from "next/server";
import { filaDeHoje } from "@/lib/flashcards-banco";

/// Os cartões de uma sessão de revisão agora.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(await filaDeHoje(id));
}
