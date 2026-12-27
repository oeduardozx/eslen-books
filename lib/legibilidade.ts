/// O texto que o pdf.js tira de uma página serve para ler? E, sem sumário,
/// onde começam os capítulos? Funções puras — rodam no leitor e no servidor.

/// Palavras que aparecem em qualquer texto corrido: artigos, preposições,
/// conjunções. Num parágrafo de verdade, uma em cada três ou quatro palavras
/// é uma destas; num texto de fonte embaralhada, quase nenhuma.
const COMUNS = new Set(
  (
    // português
    "a o as os de do da dos das em no na nos nas um uma e que se por para com não é ao mas mais como seu sua ele ela foi era" +
    // espanhol
    " el la los las en y del por con es su" +
    // inglês
    " the of and to in is was that it for on with as his he her be at by" +
    // francês e italiano
    " le les des et est du il di che per non"
  ).split(" "),
);

/// A página tem texto de verdade? Falso para página escaneada (quase nada
/// de texto) e para fonte sem tabela de caracteres, que o pdf.js lê como
/// "|$#%" ou como letras trocadas.
export function textoLegivel(texto: string): boolean {
  const semEspaco = texto.replace(/\s/g, "");
  const palavras = texto.toLowerCase().match(/\p{L}+/gu) ?? [];
  const letras = palavras.reduce((soma, p) => soma + p.length, 0);

  if (letras < 40) return false;
  if (letras / semEspaco.length < 0.5) return false;
  if (palavras.length >= 25) {
    const comuns = palavras.filter((p) => COMUNS.has(p)).length;
    if (comuns / palavras.length < 0.04) return false;
  }
  return true;
}

export type CapituloDetectado = { titulo: string; inicio: number; fim: number };

const ROMANOS: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function deRomano(s: string): number | null {
  if (!/^[IVXLCDM]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const atual = ROMANOS[s[i]];
    const proximo = ROMANOS[s[i + 1]] ?? 0;
    total += atual < proximo ? -atual : atual;
  }
  return total > 0 && total < 200 ? total : null;
}

const POR_EXTENSO: Record<string, number> = {
  um: 1, dois: 2, "três": 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
  oito: 8, nove: 9, dez: 10, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/// Uma linha que é título de capítulo, e o número dele. Aceita "Capítulo 3",
/// "CAPÍTULO III", "Chapter Two" e o numeral romano sozinho na linha ("IV"),
/// que é como muito livro de ficção abre capítulo. O OCR costuma ler o "I"
/// romano como "l", "|" ou "1" — tudo isso conta como "I".
export function numeroDoTitulo(
  linha: string,
): { numero: number; titulo: string; romano: boolean } | null {
  const limpa = linha.trim().replace(/[.:—–-]+$/, "").trim();
  if (!limpa || limpa.length > 70) return null;

  const comNome = limpa.match(
    /^(cap[íi]tulo|chapter|parte|part)\s+([0-9]{1,3}|[IVXLCDMl|]{1,8}|\p{L}+)\b/iu,
  );
  if (comNome) {
    const bruto = comNome[2];
    const numero =
      /^\d+$/.test(bruto)
        ? Number(bruto)
        : (deRomano(bruto.toUpperCase().replace(/[l|]/g, "I")) ??
          POR_EXTENSO[bruto.toLowerCase()] ??
          null);
    return numero ? { numero, titulo: limpa, romano: false } : null;
  }

  // Numeral romano sozinho. Só maiúsculo — "vi" minúsculo é número de página
  // do prefácio — e nunca só algarismos: "11" é número de página, não "II".
  if (/^[IVXLCDMl|1]{1,7}$/.test(limpa) && !/^\d+$/.test(limpa)) {
    const romano = limpa.replace(/[l|1]/g, "I");
    const numero = deRomano(romano);
    return numero ? { numero, titulo: `Capítulo ${romano}`, romano: true } : null;
  }
  return null;
}

export function paraRomano(n: number) {
  const tabela: [number, string][] = [
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"],
    [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let saida = "";
  for (const [valor, letras] of tabela) {
    while (n >= valor) {
      saida += letras;
      n -= valor;
    }
  }
  return saida;
}

/// Capítulos achados no texto, para PDF sem sumário. Cada página é uma
/// string com as linhas separadas por "\n". Só entra título que continua a
/// contagem (1, 2, 3…): assim cabeçalho repetido no alto de cada página e
/// um "I" perdido no meio do texto não viram capítulo. A contagem aguenta
/// um título perdido — e, se no meio apareceu um numeral repetido (o OCR
/// leu "III" como "II"), é ele o que faltava.
export function capitulosPeloTexto(paginas: string[]): CapituloDetectado[] {
  const achados: CapituloDetectado[] = [];
  let ultimo = 0;
  let repetido: number | null = null;

  paginas.forEach((texto, i) => {
    for (const linha of texto.split("\n")) {
      const t = numeroDoTitulo(linha);
      if (!t) continue;
      if (t.romano && ultimo > 0 && t.numero === ultimo) {
        repetido ??= i + 1;
        continue;
      }
      if (t.numero !== ultimo + 1 && t.numero !== ultimo + 2) continue;
      if (t.numero === ultimo + 2 && repetido !== null) {
        achados.push({
          titulo: `Capítulo ${paraRomano(ultimo + 1)}`,
          inicio: repetido,
          fim: paginas.length,
        });
      }
      achados.push({ titulo: t.titulo, inicio: i + 1, fim: paginas.length });
      ultimo = t.numero;
      repetido = null;
    }
  });

  // Dois ou mais, senão não é estrutura — é acaso.
  if (achados.length < 2) return [];
  for (let i = 0; i < achados.length - 1; i++) {
    achados[i].fim = Math.max(achados[i].inicio, achados[i + 1].inicio - 1);
  }
  return achados;
}
