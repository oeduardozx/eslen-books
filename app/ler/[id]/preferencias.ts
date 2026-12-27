export type Tema = "claro" | "sepia" | "escuro";

/// "rolagem": páginas empilhadas, rolando continuamente.
/// "pagina": uma página por vez, cabendo inteira na tela.
/// "duas": duas páginas lado a lado, como um livro aberto.
export type ModoPdf = "rolagem" | "pagina" | "duas";

/// O jeito do texto no EPUB, como no Kindle: a letra ("original" deixa a do
/// livro), o espaço entre as linhas, a margem dos lados e o alinhamento.
export type LetraEpub = "original" | "georgia" | "palatino" | "sem-serifa";
export type Entrelinha = "justa" | "media" | "solta";
export type Margem = "estreita" | "media" | "larga";
export type Alinhamento = "justificado" | "esquerda";
/// O "Negrito" do Kindle: engrossa o traço de qualquer letra.
export type Peso = "normal" | "medio" | "forte";
/// O que a pílula de baixo mostra — um toque nela troca, como no Kindle.
export type Progresso = "capitulo" | "livro" | "pagina" | "impressa";

const CHAVE = "eslen_preferencias_leitura";

export type Preferencias = {
  fonte: number;
  tema: Tema;
  modoPdf: ModoPdf;
  /// Modo foco: barras somem enquanto se lê.
  foco: boolean;
  /// Mão para arrastar a página no PDF.
  mao: boolean;
  /// EPUB em duas colunas, como livro aberto.
  duasEpub: boolean;
  /// EPUB rolando para baixo, sem páginas — o texto corre direto de um
  /// capítulo para o outro.
  rolagemEpub: boolean;
  letra: LetraEpub;
  entrelinha: Entrelinha;
  margem: Margem;
  alinhamento: Alinhamento;
  peso: Peso;
  progresso: Progresso;
};

const PADRAO: Preferencias = {
  fonte: 100,
  tema: "claro",
  modoPdf: "rolagem",
  foco: true,
  mao: false,
  duasEpub: false,
  rolagemEpub: false,
  letra: "original",
  entrelinha: "media",
  margem: "media",
  alinhamento: "justificado",
  peso: "normal",
  progresso: "capitulo",
};

export function lerPreferencias(): Preferencias {
  try {
    const cru = window.localStorage.getItem(CHAVE);
    return cru ? { ...PADRAO, ...JSON.parse(cru) } : { ...PADRAO };
  } catch {
    return { ...PADRAO };
  }
}

/// Aceita mudança parcial e mescla com o que já está gravado, para quem troca
/// só o tema não apagar o modo de leitura sem querer.
export function gravarPreferencias(mudanca: Partial<Preferencias>) {
  try {
    const atual = lerPreferencias();
    window.localStorage.setItem(
      CHAVE,
      JSON.stringify({ ...atual, ...mudanca }),
    );
  } catch {
    // Preferência é conforto; se o navegador bloquear, segue sem.
  }
}

/// Zoom de cada PDF, guardado à parte: cada arquivo tem seu tamanho de
/// página, então 60% num livro não quer dizer 60% no outro.
const CHAVE_ZOOM = "eslen_zoom_por_livro";

export const ZOOM_MIN = 0.3;
export const ZOOM_MAX = 4;

/// Degraus do Ctrl + e Ctrl −, os mesmos do leitor de PDF do Firefox.
const DEGRAUS = [0.3, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

export function proximoDegrau(atual: number, direcao: 1 | -1) {
  const achado =
    direcao === 1
      ? DEGRAUS.find((d) => d > atual + 0.001)
      : [...DEGRAUS].reverse().find((d) => d < atual - 0.001);
  return achado ?? atual;
}

function lerMapaZoom(): Record<string, number> {
  try {
    return JSON.parse(window.localStorage.getItem(CHAVE_ZOOM) ?? "{}");
  } catch {
    return {};
  }
}

export function lerZoom(id: string) {
  const z = Number(lerMapaZoom()[id]);
  return Number.isFinite(z) && z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1;
}

export function gravarZoom(id: string, zoom: number) {
  try {
    const mapa = lerMapaZoom();
    if (zoom === 1) delete mapa[id];
    else mapa[id] = Math.round(zoom * 1000) / 1000;
    window.localStorage.setItem(CHAVE_ZOOM, JSON.stringify(mapa));
  } catch {
    // Sem armazenamento, o zoom só não sobrevive à próxima abertura.
  }
}

export const CORES_TEMA: Record<Tema, { fundo: string; texto: string }> = {
  claro: { fundo: "#ffffff", texto: "#232018" },
  sepia: { fundo: "#f4ecd8", texto: "#3b3426" },
  escuro: { fundo: "#14120f", texto: "#ddd5c8" },
};

/// As letras que se pode escolher no EPUB: fontes que vêm no Windows (e as
/// parecidas de outros sistemas, para o celular).
export const LETRAS: Record<LetraEpub, { rotulo: string; familia: string }> = {
  original: { rotulo: "Original", familia: "" },
  georgia: { rotulo: "Georgia", familia: 'Georgia, "Iowan Old Style", serif' },
  palatino: {
    rotulo: "Palatino",
    familia: '"Palatino Linotype", Palatino, "Book Antiqua", "URW Palladio L", serif',
  },
  "sem-serifa": {
    rotulo: "Sem serifa",
    familia: '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif',
  },
};

export const ENTRELINHAS: Record<Entrelinha, string> = {
  justa: "1.3",
  media: "1.55",
  solta: "1.85",
};

/// Largura máxima da coluna de texto, em px: margem larga é coluna estreita.
/// Linha longa demais cansa — no Kindle do computador é igual. A média dá
/// umas 65 letras por linha na letra de 125%; com 760 eram 80, cansativo.
export const COLUNAS: Record<Margem, number> = {
  estreita: 880,
  media: 640,
  larga: 520,
};

/// Contorno do traço, na cor da letra: funciona em qualquer fonte, até nas
/// que não têm negrito intermediário.
export const PESOS: Record<Peso, string> = {
  normal: "",
  medio: "0.25px currentColor",
  forte: "0.55px currentColor",
};
