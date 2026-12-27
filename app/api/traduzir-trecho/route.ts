import { NextResponse } from "next/server";
import { z } from "zod";
import { gerar } from "@/lib/parceiro";

/// Tradução do trecho selecionado no leitor (o "Traduzir" do Kindle), pela
/// mesma IA do parceiro, no esforço baixo: é um trecho curto e a pessoa está
/// esperando com o livro aberto.

const SISTEMA = `Você traduz trechos de livro selecionados por quem está lendo.
- Traduza para o português do Brasil. Se o trecho já estiver em português, traduza para o inglês.
- Responda SÓ com a tradução: sem aspas, sem "Tradução:", sem comentário.
- Natural e fiel ao sentido e ao tom; nome próprio fica como está.`;

const pedido = z.object({
  texto: z.string().trim().min(1).max(3000),
});

export async function POST(request: Request) {
  const dados = pedido.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Trecho inválido." }, { status: 400 });
  }
  const resultado = await gerar(dados.data.texto, SISTEMA, { esforco: "low" });
  if (!resultado.texto) {
    return NextResponse.json({ erro: resultado.erro ?? "A IA não respondeu." }, { status: 502 });
  }
  return NextResponse.json({ traducao: resultado.texto.trim() });
}
