export type Origem = "escrito" | "texto" | "youtube";
export type EstadoArtigo = "gerando" | "pronto" | "erro";

/// Um artigo como a grade e a ficha precisam: sem o texto inteiro.
export type ArtigoMesa = {
  id: string;
  titulo: string;
  resumo: string | null;
  /// Começo do texto, sem marcação.
  trecho: string;
  /// A primeira frase grifada (==assim==) do artigo, se houver.
  grifo: string | null;
  palavras: number;
  origem: Origem;
  videoId: string | null;
  autor: string | null;
  duracao: number | null;
  idiomaOriginal: string | null;
  estado: EstadoArtigo;
  erro: string | null;
  progresso: number;
  lido: boolean;
  favorito: boolean;
  /// Nota de 1 a 10.
  nota: number | null;
  /// Posição na grade (menor primeiro), a que a pessoa monta arrastando.
  ordem: number;
  categoriaId: string | null;
  /// "hoje", "há 3 dias"… — calculado no servidor.
  quando: string;
  /// Ordem de chegada entre todos os artigos, para o "artigo nº 007".
  numero: number;
};

export type CategoriaArtigo = { id: string; nome: string; ordem: number };

export const IDIOMAS: Record<string, string> = {
  en: "inglês",
  es: "espanhol",
  fr: "francês",
  de: "alemão",
  it: "italiano",
  ja: "japonês",
  ko: "coreano",
  zh: "chinês",
  ru: "russo",
  nl: "holandês",
};

export const minutosDeLeitura = (palavras: number) => Math.max(1, Math.round(palavras / 200));
