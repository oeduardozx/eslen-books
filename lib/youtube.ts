import { tempo } from "./artigos-escrita";

/// Legenda de vídeo do YouTube, para virar artigo. Sem chave e sem programa
/// instalado: a página do vídeo dá a chave pública da API interna, e o
/// cliente de Android dela devolve as faixas de legenda com endereço que
/// abre sem token — o cliente web passou a exigir um.

const AGENTE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

export type Video = {
  id: string;
  titulo: string;
  canal: string | null;
  duracao: number | null;
  descricao: string;
  /// Idioma da legenda usada.
  idioma: string;
  /// Legenda gerada pelo YouTube (reconhecimento de fala), não escrita à mão.
  automatica: boolean;
  /// O texto com a marca do tempo a cada trecho: "[12:34] …".
  transcricao: string;
};

export class ErroVideo extends Error {}

/// O id de 11 caracteres, de qualquer forma de endereço: watch?v=, youtu.be,
/// shorts, embed, live — ou o próprio id colado.
export function idDoVideo(entrada: string): string | null {
  const texto = entrada.trim();
  if (/^[\w-]{11}$/.test(texto)) return texto;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id =
      url.searchParams.get("v") ??
      url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1] ??
      null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

type Faixa = {
  baseUrl: string;
  languageCode: string;
  kind?: string;
};

/// Qual legenda usar. A automática diz a língua falada; dá-se preferência à
/// escrita à mão nessa mesma língua, que erra menos. Sem automática, o
/// português se houver, senão a primeira.
function escolherFaixa(faixas: Faixa[]): Faixa | null {
  if (!faixas.length) return null;
  const base = (c: string) => c.toLowerCase().split("-")[0];
  const auto = faixas.find((f) => f.kind === "asr");
  if (auto) {
    const manual = faixas.find(
      (f) => f.kind !== "asr" && base(f.languageCode) === base(auto.languageCode),
    );
    return manual ?? auto;
  }
  return faixas.find((f) => base(f.languageCode) === "pt") ?? faixas[0];
}

function desfazerEntidades(s: string) {
  // Duas passadas: a legenda vem com "&amp;#39;" — a entidade escapada.
  let texto = s;
  for (let i = 0; i < 2; i++) {
    texto = texto
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  }
  return texto;
}

/// Junta as falas em blocos de ~30 s, cada um com a marca do tempo — é o que
/// a IA usa para pôr "▶ 12:34" em cada seção do artigo.
function montarTranscricao(xml: string) {
  const falas = [...xml.matchAll(/<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g)].map(
    (m) => ({
      inicio: Number(m[1]),
      texto: desfazerEntidades(m[2]).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
    }),
  );
  const blocos: string[] = [];
  let atual: string[] = [];
  let inicioBloco = 0;
  for (const f of falas) {
    if (!f.texto) continue;
    if (!atual.length) inicioBloco = f.inicio;
    atual.push(f.texto);
    if (f.inicio - inicioBloco >= 30) {
      blocos.push(`[${tempo(inicioBloco)}] ${atual.join(" ")}`);
      atual = [];
    }
  }
  if (atual.length) blocos.push(`[${tempo(inicioBloco)}] ${atual.join(" ")}`);
  return blocos.join("\n");
}

async function pedir(url: string, init?: RequestInit) {
  const r = await fetch(url, {
    ...init,
    headers: { "User-Agent": AGENTE, "Accept-Language": "en-US,en;q=0.9", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new ErroVideo(`O YouTube respondeu ${r.status}.`);
  return r;
}

export async function buscarVideo(id: string): Promise<Video> {
  let html: string;
  try {
    html = await (await pedir(`https://www.youtube.com/watch?v=${id}`)).text();
  } catch (e) {
    throw e instanceof ErroVideo ? e : new ErroVideo("Não consegui falar com o YouTube.");
  }
  const chave = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  if (!chave) throw new ErroVideo("O YouTube não abriu a página do vídeo.");

  const resposta = await pedir(`https://www.youtube.com/youtubei/v1/player?key=${chave}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      context: { client: { clientName: "ANDROID", clientVersion: "20.10.38" } },
      videoId: id,
    }),
  });
  const dados = (await resposta.json()) as {
    playabilityStatus?: { status?: string; reason?: string };
    videoDetails?: {
      title?: string;
      author?: string;
      lengthSeconds?: string;
      shortDescription?: string;
    };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: Faixa[] } };
  };

  const situacao = dados.playabilityStatus?.status;
  if (situacao && situacao !== "OK") {
    throw new ErroVideo(
      situacao === "LOGIN_REQUIRED"
        ? "Esse vídeo pede login (é privado ou tem restrição de idade)."
        : `O YouTube não liberou esse vídeo${dados.playabilityStatus?.reason ? `: ${dados.playabilityStatus.reason}` : "."}`,
    );
  }

  const faixa = escolherFaixa(dados.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []);
  if (!faixa) {
    throw new ErroVideo(
      "Esse vídeo não tem legenda, nem a automática do YouTube — sem ela não dá para transcrever.",
    );
  }

  const xml = await (await pedir(faixa.baseUrl.replace(/&fmt=[^&]*/, ""))).text();
  const transcricao = montarTranscricao(xml);
  if (!transcricao) throw new ErroVideo("A legenda desse vídeo veio vazia.");

  const d = dados.videoDetails ?? {};
  return {
    id,
    titulo: d.title?.trim() || "Vídeo do YouTube",
    canal: d.author?.trim() || null,
    duracao: d.lengthSeconds ? Number(d.lengthSeconds) : null,
    descricao: d.shortDescription ?? "",
    idioma: faixa.languageCode,
    automatica: faixa.kind === "asr",
    transcricao,
  };
}
