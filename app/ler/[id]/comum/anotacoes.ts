/// Grifos e notas: tipos, cores e as chamadas à API, iguais para PDF e EPUB.

/// `nota` é a marca sem tinta: só a nota presa ao trecho, sem grifar.
export type Cor = "amarelo" | "verde" | "azul" | "rosa" | "nota";
export type Caneta = Exclude<Cor, "nota">;

/// As quatro canetas. `fundo` é a tinta do grifo; `nome` vai no rótulo do
/// botão, para quem não distingue as cores.
export const CORES: { cor: Caneta; nome: string; fundo: string }[] = [
  { cor: "amarelo", nome: "Amarelo", fundo: "#ffe27a" },
  { cor: "verde", nome: "Verde", fundo: "#b8d99b" },
  { cor: "azul", nome: "Azul", fundo: "#a8cfe8" },
  { cor: "rosa", nome: "Rosa", fundo: "#f0b8c8" },
];

export const FUNDO: Record<Cor, string> = {
  ...(Object.fromEntries(CORES.map((c) => [c.cor, c.fundo])) as Record<Caneta, string>),
  nota: "transparent",
};

/// O traço pontilhado que marca o trecho de uma nota sem grifo — o azul do
/// acento, a mesma tinta do post-it.
export const TRACO_NOTA = "#2d5bd1";

/// `[x, y, largura, altura]` em frações da página.
export type Retangulo = [number, number, number, number];

export type Grifo = {
  id: string;
  location: string;
  texto: string;
  note: string | null;
  color: Cor;
  rects: string | null;
  createdAt: string;
};

export function retangulos(grifo: Grifo): Retangulo[] {
  if (!grifo.rects) return [];
  try {
    return JSON.parse(grifo.rects) as Retangulo[];
  } catch {
    return [];
  }
}

/// Nota sobre um trecho que ainda não tem grifo. Fica só na tela, com `id`
/// vazio, até a nota ser escrita — fechar em branco não deixa marca.
export function notaNova(location: string, texto: string, rects?: Retangulo[]): Grifo {
  return {
    id: "",
    location,
    texto,
    note: null,
    color: "nota",
    rects: rects ? JSON.stringify(rects) : null,
    createdAt: new Date().toISOString(),
  };
}

export async function listarGrifos(livro: string): Promise<Grifo[]> {
  const r = await fetch(`/api/livros/${livro}/grifos`);
  return r.ok ? r.json() : [];
}

export async function criarGrifo(
  livro: string,
  dados: {
    location: string;
    texto: string;
    color: Cor;
    note?: string | null;
    rects?: Retangulo[];
  },
): Promise<Grifo | null> {
  const r = await fetch(`/api/livros/${livro}/grifos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });
  return r.ok ? r.json() : null;
}

export async function atualizarGrifo(
  id: string,
  mudanca: { note?: string | null; color?: Cor },
) {
  const r = await fetch(`/api/grifos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(mudanca),
  });
  return r.ok;
}

export async function apagarGrifo(id: string) {
  const r = await fetch(`/api/grifos/${id}`, { method: "DELETE" });
  return r.ok;
}

/// O caderno do livro em Markdown: título, autor e cada grifo como citação,
/// com a nota embaixo. Baixa como arquivo.
export function exportarCaderno(
  titulo: string,
  autor: string | null,
  grifos: Grifo[],
  rotulo: (g: Grifo) => string,
) {
  const partes = [
    `# ${titulo}`,
    autor ? `_${autor}_` : "",
    `${grifos.length} ${grifos.length === 1 ? "grifo" : "grifos"} · exportado do Eslen Books em ${new Date().toLocaleDateString("pt-BR")}`,
    ...grifos.map((g) =>
      [
        `## ${rotulo(g)}`,
        g.texto
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n"),
        g.note ? `**Nota:** ${g.note}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    ),
  ].filter(Boolean);

  const blob = new Blob([partes.join("\n\n") + "\n"], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${titulo.replace(/[\\/:*?"<>|]+/g, " ").trim()} — caderno.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
