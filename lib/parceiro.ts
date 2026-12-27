import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/// O parceiro de leitura conversa pelo Claude Code instalado na máquina, no
/// modo sem tela (`claude -p`), usando o login da assinatura Pro. Não há
/// chave de API: quem responde é a mesma conta do Claude, e o uso conta no
/// limite do plano.
///
/// Três cuidados:
/// - Sem ferramentas (`--tools ""`): o parceiro só conversa; não lê arquivo,
///   não roda comando, não abre site.
/// - Numa pasta vazia fora do projeto: o Claude Code carrega o CLAUDE.md da
///   pasta em que roda e das de cima, e o do projeto fala de Next.js, não de
///   livros.
/// - Com um ambiente limpo: variáveis `CLAUDE*`/`ANTHROPIC*` herdadas (de um
///   Claude Code aberto, por exemplo) fazem o processo filho travar ou
///   cobrar de outra conta.

export const SISTEMA = `Você é o parceiro de leitura do Eslen Books: um amigo que está lendo o mesmo livro e conversa sobre ele.

Como responder:
- Português do Brasil, tom casual e direto, como quem conversa no intervalo da leitura.
- Curto por padrão: um ou dois parágrafos. Vá além só quando pedirem.
- Use o texto da página e o trecho selecionado que vêm junto da pergunta. Quando a resposta estiver no texto, cite a frase entre aspas.
- Não invente o que o livro diz. Se não dá pra saber pelo trecho, diga isso e responda com o que você sabe do livro, deixando claro que é conhecimento geral.
- Não conte o que acontece depois do ponto em que a pessoa está, a menos que ela peça.
- Pode usar **negrito** e listas curtas; nada de títulos.`;

export type Resultado = { texto: string; sessao: string | null; erro?: string };

/// Foto da página, para livro escaneado — página que é só imagem, sem texto
/// que o leitor consiga extrair. Vai como imagem na mensagem, e o Claude lê.
export type Imagem = { dados: string; tipo: "image/jpeg" | "image/png" };

/// Onde o Claude Code guarda as conversas do parceiro. Precisa ser sempre a
/// mesma pasta: a sessão retomada com `--resume` é procurada pela pasta.
function pastaDeTrabalho() {
  const pasta = path.join(os.tmpdir(), "eslen-parceiro");
  mkdirSync(pasta, { recursive: true });
  return pasta;
}

/// Modelo e esforço do parceiro: Sonnet, no esforço extra (escolha do
/// usuário). O esforço cai para "high" se o Claude Code instalado for antigo
/// demais para conhecer o "xhigh".
const MODELO = "claude-sonnet-5";
let esforco: "xhigh" | "high" = "xhigh";

type Cli = { exe: string; base: string[]; versao: string };
let cliEncontrado: Cli | null | undefined;

function compararVersao(a: string, b: string) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/// Acha o Claude Code instalado — o mais novo, se houver mais de um (o npm
/// pode ter prefixos diferentes ao longo do tempo). As versões novas trazem
/// um executável nativo; as antigas, um cli.js que roda pelo Node. Nos dois
/// casos, sem shell no meio — e com isso sem o problema de escapar a
/// pergunta.
function comando(): Cli | null {
  if (cliEncontrado !== undefined) return cliEncontrado;

  const explicito = process.env.ESLEN_CLAUDE_CLI;
  if (explicito && existsSync(explicito)) {
    cliEncontrado = explicito.endsWith(".js")
      ? { exe: process.execPath, base: [explicito], versao: "?" }
      : { exe: explicito, base: [], versao: "?" };
    return cliEncontrado;
  }

  const pastas = new Set<string>();
  if (process.env.npm_config_prefix) pastas.add(process.env.npm_config_prefix);
  if (process.env.APPDATA) pastas.add(path.join(process.env.APPDATA, "npm"));
  for (const p of (process.env.PATH ?? "").split(path.delimiter)) {
    if (p) pastas.add(p);
  }

  const candidatos: Cli[] = [];
  for (const pasta of pastas) {
    const pacote = path.join(pasta, "node_modules", "@anthropic-ai", "claude-code");
    const manifesto = path.join(pacote, "package.json");
    if (!existsSync(manifesto)) continue;
    let versao = "0";
    try {
      versao = JSON.parse(readFileSync(manifesto, "utf8")).version ?? "0";
    } catch {
      // manifesto ilegível: vale como versão zero
    }
    const exe = path.join(
      pacote,
      "bin",
      process.platform === "win32" ? "claude.exe" : "claude",
    );
    const js = path.join(pacote, "cli.js");
    if (existsSync(exe)) candidatos.push({ exe, base: [], versao });
    else if (existsSync(js)) candidatos.push({ exe: process.execPath, base: [js], versao });
  }

  candidatos.sort((a, b) => compararVersao(b.versao, a.versao));
  cliEncontrado =
    candidatos[0] ??
    (process.platform === "win32" ? null : { exe: "claude", base: [], versao: "?" });
  return cliEncontrado;
}

function ambienteLimpo() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([chave]) => !/^(CLAUDE|ANTHROPIC)/i.test(chave),
    ),
  ) as NodeJS.ProcessEnv;
}

const SEM_RESPOSTA_MS = 60_000;
const TEMPO_MAXIMO_MS = 300_000;

export const ERRO_LOGIN =
  "O Claude Code precisa de login de novo. Abra um terminal, rode `claude auth login` e entre com a sua conta do Pro.";

/// Faz a pergunta e vai entregando o texto conforme chega. Retoma a sessão do
/// livro (ou do artigo) quando existe; se ela sumiu do disco, começa outra.
export async function perguntar(
  prompt: string,
  sessao: string | null,
  aoTexto: (pedaco: string) => void,
  sinal?: AbortSignal,
  imagem?: Imagem | null,
  sistema: string = SISTEMA,
  /// Modelo e esforço próprios — o professor do estudo, por exemplo, vai no
  /// esforço médio para responder sem a pessoa esperar muito.
  ajustes: { modelo?: string; esforco?: "low" | "medium" | "high" } = {},
): Promise<Resultado> {
  const imagens = imagem ? [imagem] : [];
  const opcoes = (s: string | null): Opcoes => ({ sistema, sessao: s, imagens, ...ajustes });
  const primeira = await rodar(prompt, aoTexto, sinal, opcoes(sessao));
  // Claude Code antigo não conhece o esforço extra: aprende e tenta de novo.
  if (primeira.erro && /xhigh/i.test(primeira.erro) && esforco === "xhigh") {
    esforco = "high";
    return perguntar(prompt, sessao, aoTexto, sinal, imagem, sistema, ajustes);
  }
  if (sessao && primeira.erro && /no conversation found/i.test(primeira.erro)) {
    return rodar(prompt, aoTexto, sinal, opcoes(null));
  }
  return primeira;
}

/// Uma geração avulsa — mapa mental, perguntas, rascunho de artigo —, com
/// instruções próprias e sem guardar conversa. Mais paciente que o parceiro:
/// com o livro inteiro de entrada, o esforço extra pode pensar por minutos.
export async function gerar(
  prompt: string,
  sistema: string,
  extra: {
    imagens?: Imagem[];
    aoTexto?: (pedaco: string) => void;
    /// Menos que o extra, para trabalho que não precisa pensar tanto — a
    /// tradução, que vai em muitos pedaços, por exemplo.
    esforco?: "low" | "medium" | "high";
    /// Outro modelo que o do parceiro (nome ou apelido do Claude Code, como
    /// "sonnet").
    modelo?: string;
    /// Ferramentas que o Claude pode usar neste pedido (por padrão, nenhuma) —
    /// "WebSearch" e "WebFetch", para um pedido que precise buscar na web.
    ferramentas?: string[];
  } = {},
): Promise<Resultado> {
  const resultado = await rodar(prompt, extra.aoTexto ?? (() => {}), undefined, {
    sistema,
    sessao: false,
    imagens: extra.imagens ?? [],
    esforco: extra.esforco,
    modelo: extra.modelo,
    ferramentas: extra.ferramentas,
    semRespostaMs: 180_000,
    maximoMs: 15 * 60_000,
  });
  if (resultado.erro && /xhigh/i.test(resultado.erro) && esforco === "xhigh") {
    esforco = "high";
    return gerar(prompt, sistema, extra);
  }
  return resultado;
}

type Opcoes = {
  sistema: string;
  /// Texto: retoma essa sessão. `null`: começa uma, guardada para retomar.
  /// `false`: não guarda conversa nenhuma.
  sessao: string | null | false;
  imagens: Imagem[];
  esforco?: "low" | "medium" | "high";
  modelo?: string;
  ferramentas?: string[];
  semRespostaMs?: number;
  maximoMs?: number;
};

function rodar(
  prompt: string,
  aoTexto: (pedaco: string) => void,
  sinal: AbortSignal | undefined,
  o: Opcoes,
): Promise<Resultado> {
  const sessao = o.sessao === false ? null : o.sessao;
  const imagem = o.imagens.length > 0;
  const cmd = comando();
  if (!cmd) {
    return Promise.resolve({
      texto: "",
      sessao,
      erro: "Não achei o Claude Code instalado neste computador.",
    });
  }

  const novaSessao = sessao ?? randomUUID();
  // O Windows corta a linha de comando em 32 mil caracteres: instrução longa
  // (um artigo inteiro, com a transcrição do vídeo) vai por arquivo.
  const arquivoSistema =
    o.sistema.length > 8000 ? path.join(pastaDeTrabalho(), `${randomUUID()}.txt`) : null;
  if (arquivoSistema) writeFileSync(arquivoSistema, o.sistema, "utf8");
  // Com o login vencido, o Claude Code fica tentando por minutos e não diz
  // nada na saída; o motivo só aparece no log de depuração.
  const log = path.join(pastaDeTrabalho(), `${randomUUID()}.log`);
  const args = [
    ...cmd.base,
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--tools",
    o.ferramentas?.length ? o.ferramentas.join(",") : "",
    ...(o.ferramentas?.length ? ["--allowedTools", o.ferramentas.join(" ")] : []),
    "--disable-slash-commands",
    "--strict-mcp-config",
    ...(arquivoSistema
      ? ["--system-prompt-file", arquivoSistema]
      : ["--system-prompt", o.sistema]),
    "--model",
    o.modelo ?? MODELO,
    "--effort",
    o.esforco ?? esforco,
    "--debug-file",
    log,
    ...(o.sessao === false
      ? ["--no-session-persistence"]
      : sessao
        ? ["--resume", sessao]
        : ["--session-id", novaSessao]),
    // Com foto, a pergunta entra como mensagem estruturada (texto + imagem);
    // sem, como texto puro.
    ...(imagem ? ["--input-format", "stream-json"] : []),
  ];

  return new Promise((resolver) => {
    const filho = spawn(cmd.exe, args, {
      cwd: pastaDeTrabalho(),
      env: ambienteLimpo(),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let texto = "";
    let sessaoFinal: string | null = o.sessao === false ? null : novaSessao;
    let erro: string | undefined;
    let buffer = "";
    let saidaDeErro = "";
    let terminou = false;
    let recebeuDelta = false;
    /// Resultado com erro: a explicação ("No conversation found…") vem pelo
    /// stderr, que pode chegar depois do resultado.
    let erroDoResultado: string | null = null;

    /// `matar: false` quando a resposta chegou inteira: o Claude Code ainda
    /// grava a conversa no disco ao sair, e matá-lo ali deixava a sessão
    /// vazia — a pergunta seguinte, que retoma a sessão, falhava.
    const encerrar = (motivo?: string, matar = true) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(semResposta);
      clearTimeout(maximo);
      clearInterval(vigia);
      if (motivo && !texto) erro = motivo;
      // Com o limite do plano estourado, o Claude Code às vezes devolve o
      // aviso como se fosse a resposta ("You've hit your weekly limit ·
      // resets …"). Isso é erro: a tradução chegou a gravar o aviso no lugar
      // de 30 pedaços do livro.
      const aviso = texto.trim();
      if (aviso.length < 400 && /hit your (weekly |daily |session )?(usage )?limit|usage limit reached|limit · resets/i.test(aviso)) {
        erro = `Seu limite do Pro acabou por agora. ${aviso.split(/\r?\n/)[0]}`;
        texto = "";
      }
      if (filho.exitCode === null && !filho.killed) {
        if (matar) filho.kill();
        else setTimeout(() => filho.exitCode === null && filho.kill(), 20_000);
      }
      resolver({ texto: texto.trim(), sessao: sessaoFinal, erro });
    };

    const descreverErro = (codigo?: number | null) => {
      // Sem os códigos de cor do terminal: o erro de opção inválida termina
      // numa linha que é só "\x1b[0m", e ela escondia o motivo — o "xhigh"
      // que o Claude Code antigo recusa nunca era reconhecido.
      const ultimaLinha = saidaDeErro
        .replace(/\x1b\[[\d;]*m/g, "")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !/^Assertion failed/i.test(l))
        .pop();
      // Fechou de repente, sem dizer nada: código de queda do Windows
      // (0xC0000…) ou abort (134). Quase sempre é falta de memória.
      const caiu =
        codigo !== undefined && codigo !== null && (codigo >= 0xc0000000 || codigo === 134);
      const descricao =
        [erroDoResultado, ultimaLinha].filter(Boolean).join(" — ") ||
        (caiu
          ? "O Claude fechou de repente — quase sempre é falta de memória no computador. Feche alguns programas e tente de novo."
          : "O Claude devolveu um erro.");
      return /usage limit|rate.?limit|limite/i.test(descricao)
        ? `Seu limite do Pro acabou por agora. ${descricao}`
        : descricao;
    };

    const semResposta = setTimeout(
      () =>
        encerrar(
          "O Claude não respondeu a tempo. Se continuar assim, confira o login com `claude auth login`.",
        ),
      o.semRespostaMs ?? SEM_RESPOSTA_MS,
    );
    const maximo = setTimeout(() => encerrar(), o.maximoMs ?? TEMPO_MAXIMO_MS);
    const vigia = setInterval(async () => {
      if (texto) return;
      const conteudo = await readFile(log, "utf8").catch(() => "");
      if (/authentication_error|OAuth access token has expired/i.test(conteudo)) {
        encerrar(ERRO_LOGIN);
      }
    }, 1500);
    sinal?.addEventListener("abort", () => encerrar("Pergunta cancelada."));

    function tratarLinha(linha: string) {
      if (!linha.trim()) return;
      // O Claude Code tenta de novo várias vezes com o login vencido antes
      // de desistir; não há por que esperar por isso.
      if (/authentication_error|OAuth access token has expired/i.test(linha)) {
        encerrar(ERRO_LOGIN);
        return;
      }

      let evento: {
        type?: string;
        subtype?: string;
        session_id?: string;
        is_error?: boolean;
        result?: string;
        errors?: string[];
        event?: { type?: string; delta?: { type?: string; text?: string } };
        message?: { content?: { type: string; text?: string }[] };
      };
      try {
        evento = JSON.parse(linha);
      } catch {
        return;
      }

      if (evento.session_id) sessaoFinal = evento.session_id;
      // Qualquer evento do modelo é sinal de vida: no esforço extra ele pode
      // pensar por um bom tempo antes da primeira palavra.
      if (evento.type === "stream_event") clearTimeout(semResposta);

      if (
        evento.type === "stream_event" &&
        evento.event?.type === "content_block_delta" &&
        evento.event.delta?.type === "text_delta" &&
        evento.event.delta.text
      ) {
        recebeuDelta = true;
        clearTimeout(semResposta);
        texto += evento.event.delta.text;
        aoTexto(evento.event.delta.text);
      } else if (evento.type === "assistant" && !recebeuDelta) {
        // Versões sem mensagens parciais entregam a resposta inteira aqui.
        const inteiro = (evento.message?.content ?? [])
          .filter((b) => b.type === "text")
          .map((b) => b.text ?? "")
          .join("");
        if (inteiro) {
          clearTimeout(semResposta);
          texto += inteiro;
          aoTexto(inteiro);
        }
      } else if (evento.type === "result") {
        if (evento.is_error && !texto) {
          erroDoResultado = evento.result || evento.errors?.join(" ") || "";
          // Espera o processo fechar para juntar o stderr; se demorar,
          // desiste com o que tiver.
          setTimeout(() => encerrar(descreverErro()), 4000);
          return;
        }
        encerrar(undefined, false);
      }
    }

    filho.stdout.setEncoding("utf8");
    filho.stdout.on("data", (pedaco: string) => {
      buffer += pedaco;
      let quebra = buffer.indexOf("\n");
      while (quebra !== -1) {
        tratarLinha(buffer.slice(0, quebra));
        buffer = buffer.slice(quebra + 1);
        quebra = buffer.indexOf("\n");
      }
    });
    filho.stderr.setEncoding("utf8");
    filho.stderr.on("data", (pedaco: string) => {
      saidaDeErro = (saidaDeErro + pedaco).slice(-2000);
      if (/cannot be launched inside another Claude Code/i.test(saidaDeErro)) {
        encerrar("O Claude Code se recusou a abrir dentro de outra sessão.");
      }
    });
    filho.on("error", () => {
      if (arquivoSistema) rm(arquivoSistema, { force: true }).catch(() => {});
      encerrar("Não consegui abrir o Claude Code neste computador.");
    });
    filho.on("close", (codigo) => {
      // O log só pode ser apagado depois que o processo solta o arquivo.
      rm(log, { force: true }).catch(() => {});
      if (arquivoSistema) rm(arquivoSistema, { force: true }).catch(() => {});
      if (buffer) tratarLinha(buffer);
      encerrar(
        erroDoResultado !== null || (codigo && !texto)
          ? descreverErro(codigo)
          : undefined,
      );
    });

    filho.stdin.end(
      imagem
        ? JSON.stringify({
            type: "user",
            message: {
              role: "user",
              content: [
                ...o.imagens.map((img) => ({
                  type: "image",
                  source: { type: "base64", media_type: img.tipo, data: img.dados },
                })),
                { type: "text", text: prompt },
              ],
            },
          }) + "\n"
        : prompt,
      "utf8",
    );
  });
}
