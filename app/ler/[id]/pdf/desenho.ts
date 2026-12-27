/// Desenho à mão sobre a página do PDF: traços de caneta, passadas de
/// marca-texto livre e textos soltos. Tudo em frações da página (0–1), para
/// valer em qualquer zoom; a espessura é em pixels de uma página de 1000px
/// de largura.

export type Traco = {
  tipo: "caneta" | "marca";
  cor: string;
  espessura: number;
  pontos: [number, number][];
};

export type TextoSolto = {
  id: string;
  x: number;
  y: number;
  texto: string;
  cor: string;
};

export type DesenhoPagina = { tracos: Traco[]; textos: TextoSolto[] };

export const VAZIO: DesenhoPagina = { tracos: [], textos: [] };

export type Ferramenta =
  | { tipo: "caneta"; cor: string; espessura: number }
  | { tipo: "marca"; cor: string; espessura: number }
  | { tipo: "texto"; cor: string }
  | { tipo: "borracha" };

export const CANETAS = [
  { cor: "#1f2430", nome: "Preta" },
  { cor: "#2d5bd1", nome: "Azul" },
  { cor: "#c2413a", nome: "Vermelha" },
];

export const ESPESSURAS = [
  { valor: 1.6, nome: "Fina" },
  { valor: 3, nome: "Média" },
  { valor: 5.5, nome: "Grossa" },
];

export const MARCA_TEXTO = { cor: "#ffd84a", espessura: 16 };

export function desenhar(
  ctx: CanvasRenderingContext2D,
  tracos: Traco[],
  largura: number,
  altura: number,
) {
  ctx.clearRect(0, 0, largura, altura);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const escala = largura / 1000;
  for (const t of tracos) desenharTraco(ctx, t, largura, altura, escala);
}

export function desenharTraco(
  ctx: CanvasRenderingContext2D,
  t: Traco,
  largura: number,
  altura: number,
  escala: number,
) {
  if (t.pontos.length === 0) return;
  ctx.save();
  if (t.tipo === "marca") {
    ctx.globalAlpha = 0.38;
    ctx.globalCompositeOperation = "multiply";
    ctx.lineCap = "butt";
  }
  ctx.strokeStyle = t.cor;
  ctx.lineWidth = Math.max(t.espessura * escala, 0.75);
  ctx.beginPath();
  const [x0, y0] = t.pontos[0];
  ctx.moveTo(x0 * largura, y0 * altura);
  if (t.pontos.length === 1) {
    ctx.lineTo(x0 * largura + 0.1, y0 * altura);
  }
  // Curvas pelos pontos médios: o traço sai liso mesmo com o mouse aos pulos.
  for (let i = 1; i < t.pontos.length - 1; i++) {
    const [x1, y1] = t.pontos[i];
    const [x2, y2] = t.pontos[i + 1];
    ctx.quadraticCurveTo(
      x1 * largura,
      y1 * altura,
      ((x1 + x2) / 2) * largura,
      ((y1 + y2) / 2) * altura,
    );
  }
  const [xf, yf] = t.pontos[t.pontos.length - 1];
  ctx.lineTo(xf * largura, yf * altura);
  ctx.stroke();
  ctx.restore();
}

/// O traço passa perto do ponto? `tolerancia` em frações da largura.
export function tocaTraco(
  t: Traco,
  x: number,
  y: number,
  proporcao: number,
  tolerancia: number,
) {
  const raio = tolerancia + t.espessura / 2000;
  return t.pontos.some(([px, py]) => {
    const dx = px - x;
    const dy = (py - y) / proporcao;
    return dx * dx + dy * dy <= raio * raio;
  });
}
