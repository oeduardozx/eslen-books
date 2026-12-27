"use client";

import {
  Bookmark,
  FileText,
  GraduationCap,
  Headphones,
  MessagesSquare,
  NotebookPen,
  PanelLeft,
  Search,
  Trash2,
  Type,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book, Contents, Rendition } from "epubjs";
import Aparencia from "./comum/Aparencia";
import {
  apagarGrifo,
  atualizarGrifo,
  criarGrifo,
  exportarCaderno,
  FUNDO,
  TRACO_NOTA,
  listarGrifos,
  notaNova,
  type Cor,
  type Grifo,
} from "./comum/anotacoes";
import Barra, { type BotaoBarra } from "./comum/Barra";
import Bolha from "./comum/Bolha";
import Caderno from "./comum/Caderno";
import Dicionario from "./comum/Dicionario";
import EditorNota from "./comum/EditorNota";
import Gaveta, { Abas, ItemGaveta } from "./comum/Gaveta";
import Parceiro from "./comum/Parceiro";
import Rodape from "./comum/Rodape";
import Traducao from "./comum/Traducao";
import Vocabulario from "./comum/Vocabulario";
import Xray from "./comum/Xray";
import Ouvinte from "./epub/Ouvinte";
import { useOuvir } from "./epub/useOuvir";
import { fraseDaSelecao, guardarPalavra } from "./comum/palavras";
import { useBarras } from "./comum/useBarras";
import { tempoRestante, useTempo } from "./comum/useTempo";
import { salvarProgresso } from "./salvarProgresso";
import {
  COLUNAS,
  CORES_TEMA,
  ENTRELINHAS,
  LETRAS,
  PESOS,
  gravarPreferencias,
  lerPreferencias,
  type Alinhamento,
  type Entrelinha,
  type LetraEpub,
  type Margem,
  type Peso,
  type Progresso,
  type Tema,
} from "./preferencias";

type Props = {
  id: string;
  titulo: string;
  autor: string | null;
  posicaoSalva: string | null;
  lingua: string | null;
  /// E-book feito de um PDF: o id do PDF, para abrir a mesma página nele.
  pdfDeOrigem?: string | null;
};

type ItemSumario = { label: string; href: string; nivel: number };
type Marcador = { id: string; location: string; label: string | null };
type Resultado = { cfi: string; excerpt: string };

/// O que o epub.js conta de onde a leitura está.
type Local = {
  start: {
    cfi: string;
    href: string;
    /// Posição do arquivo na ordem de leitura.
    index: number;
    percentage?: number;
    displayed: { page: number; total: number };
  };
  end: { cfi: string };
  atStart?: boolean;
  atEnd?: boolean;
};

type BolhaAberta =
  | { tipo: "selecao"; ancora: DOMRect; cfi: string; texto: string }
  | { tipo: "grifo"; ancora: DOMRect; grifo: Grifo };

function aplicarEstilo(rendicao: Rendition, tamanho: number, novoTema: Tema) {
  const cores = CORES_TEMA[novoTema];
  rendicao.themes.fontSize(`${tamanho}%`);
  rendicao.themes.override("color", cores.texto);
  rendicao.themes.override("background", cores.fundo);
}

type JeitoDoTexto = {
  letra: LetraEpub;
  entrelinha: Entrelinha;
  alinhamento: Alinhamento;
  peso: Peso;
};

/// Letra, entrelinha e alinhamento vão no <body> de cada página, com
/// !important, e o parágrafo herda. "Original" tira a letra imposta e volta
/// a do livro.
function aplicarTexto(rendicao: Rendition, texto: JeitoDoTexto) {
  rendicao.themes.override("font-family", LETRAS[texto.letra].familia, true);
  rendicao.themes.override("line-height", ENTRELINHAS[texto.entrelinha], true);
  rendicao.themes.override("text-align", texto.alinhamento === "esquerda" ? "left" : "justify", true);
  rendicao.themes.override("-webkit-text-stroke", PESOS[texto.peso], true);
}

/// A página do livro impresso, no e-book feito de PDF: cada bloco que começa
/// numa página nova do PDF traz `data-pagina`, e o <body> traz a página em
/// que o arquivo começa e o total. A da tela é a do último marco antes do
/// começo dela. EPUB de fora não tem marcos — fica nulo.
function paginaImpressa(
  rendicao: Rendition,
  local: Local,
  comparar: (a: string, b: string) => number,
) {
  const contents = (rendicao.getContents() as unknown as Contents[]).find(
    (c) => (c as unknown as { sectionIndex: number }).sectionIndex === local.start.index,
  );
  const corpo = contents?.document?.body;
  if (!contents || !corpo?.dataset.paginas) return null;
  let pagina = Number(corpo.dataset.pagina) || 1;
  for (const el of corpo.querySelectorAll<HTMLElement>("[data-pagina]")) {
    if (comparar(contents.cfiFromNode(el), local.start.cfi) > 0) break;
    pagina = Number(el.dataset.pagina);
  }
  return { pagina, total: Number(corpo.dataset.paginas) };
}

/// A roda do mouse (ou dois dedos no touchpad) vira a página, como no
/// Kindle do computador. Um gesto vira uma página só: o touchpad segue
/// mandando eventos por quase um segundo depois do deslize (inércia), então a
/// virada só rearma depois de 200 ms sem evento nenhum.
function criarRoda(virar: (direcao: 1 | -1) => void) {
  let soma = 0;
  let ultimo = 0;
  let virou = false;
  return (e: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean }) => {
    // Ctrl + roda (e a pinça do touchpad) é zoom, não página.
    if (e.ctrlKey) return;
    const agora = Date.now();
    if (agora - ultimo > 200) {
      soma = 0;
      virou = false;
    }
    ultimo = agora;
    if (virou) return;
    // O Firefox (e o Zen) contam a roda em linhas, não em pixels.
    const escala = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1;
    soma += (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * escala;
    if (Math.abs(soma) >= 40) {
      virou = true;
      virar(soma > 0 ? 1 : -1);
    }
  };
}

/// Achata a árvore do sumário mantendo o nível para recuo visual.
function achatarSumario(
  itens: { label: string; href: string; subitems?: unknown[] }[],
  nivel = 0,
): ItemSumario[] {
  return itens.flatMap((item) => [
    { label: item.label.trim(), href: item.href, nivel },
    ...achatarSumario(
      (item.subitems ?? []) as { label: string; href: string }[],
      nivel + 1,
    ),
  ]);
}

const semAncora = (href: string) => href.split("#")[0];

export default function LeitorEpub({
  id,
  titulo,
  autor,
  posicaoSalva,
  lingua,
  pdfDeOrigem,
}: Props) {
  const router = useRouter();
  const areaRef = useRef<HTMLDivElement>(null);
  const rendicaoRef = useRef<Rendition | null>(null);
  const livroRef = useRef<Book | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [local, setLocal] = useState<Local | null>(null);
  const [percentual, setPercentual] = useState<number | null>(null);
  const [localizacoesProntas, setLocalizacoesProntas] = useState(false);
  /// O livro também em estado (além do ref): as contas feitas na
  /// renderização — porcentagem de cada grifo — não podem ler ref.
  const [livro, setLivro] = useState<Book | null>(null);
  const [compararCfi, setCompararCfi] = useState<
    ((a: string, b: string) => number) | null
  >(null);

  const [gavetaEsquerda, setGavetaEsquerda] = useState<
    "sumario" | "marcadores" | "palavras" | "xray" | "busca" | null
  >(null);
  const [gavetaDireita, setGavetaDireita] = useState<"caderno" | "parceiro" | null>(
    null,
  );
  const [menu, setMenu] = useState(false);

  const [sumario, setSumario] = useState<ItemSumario[]>([]);
  const [marcadores, setMarcadores] = useState<Marcador[]>([]);
  const [grifos, setGrifos] = useState<Grifo[]>([]);
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [buscando, setBuscando] = useState(false);

  const [fonte, setFonte] = useState(100);
  const [tema, setTema] = useState<Tema>("claro");
  const [foco, setFoco] = useState(true);
  const [duas, setDuas] = useState(false);
  const [rolagem, setRolagem] = useState(false);
  /// Trocar entre páginas e rolagem refaz a rendição (o epub.js usa outro
  /// gerenciador): a versão sobe e o carregamento roda de novo, no mesmo lugar.
  const [versao, setVersao] = useState(0);
  const posicaoRef = useRef<string | null>(null);
  const dadosRef = useRef<ArrayBuffer | null>(null);
  const rodaRef = useRef<ReturnType<typeof criarRoda> | null>(null);
  const [letra, setLetra] = useState<LetraEpub>("original");
  const [entrelinha, setEntrelinha] = useState<Entrelinha>("media");
  const [margem, setMargem] = useState<Margem>("media");
  const [alinhamento, setAlinhamento] = useState<Alinhamento>("justificado");
  const [peso, setPeso] = useState<Peso>("normal");
  const [progresso, setProgresso] = useState<Progresso>("capitulo");
  const [impressa, setImpressa] = useState<{ pagina: number; total: number } | null>(null);
  /// Quantas localizações (pedaços de mil letras) cada arquivo do livro tem:
  /// com as páginas do capítulo, dá o tempo que falta no livro inteiro.
  const locaisPorSecao = useRef(new Map<number, number>());

  const [bolha, setBolha] = useState<BolhaAberta | null>(null);
  const bolhaAbertaEm = useRef(0);
  const [nota, setNota] = useState<{ grifo: Grifo; ancora: DOMRect } | null>(null);
  const [dicionario, setDicionario] = useState<{
    palavra: string;
    ancora: DOMRect;
  } | null>(null);
  const [traducao, setTraducao] = useState<{ texto: string; ancora: DOMRect } | null>(null);
  const [trechoParceiro, setTrechoParceiro] = useState<string | null>(null);
  const [retorno, setRetorno] = useState<{ cfi: string; rotulo: string } | null>(
    null,
  );

  /* ---------------- carregamento do livro ---------------- */

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const modulo = await import("epubjs");
        const ePub = modulo.default;
        const Cfi = modulo.EpubCFI;
        setCompararCfi(() => (a: string, b: string) => new Cfi().compare(a, b));

        // Entregamos o binário: por URL sem extensão .epub, o epub.js trataria
        // o caminho como pasta de EPUB descompactado.
        let dados = dadosRef.current;
        if (!dados) {
          const resposta = await fetch(`/api/livros/${id}/arquivo`);
          if (!resposta.ok) throw new Error("download falhou");
          dados = await resposta.arrayBuffer();
          dadosRef.current = dados;
        }

        if (!ativo || !areaRef.current) return;

        const livro = ePub(dados, { openAs: "binary" });
        livroRef.current = livro;

        // Garante spine e metadados antes de renderizar.
        await livro.ready;
        if (!ativo || !areaRef.current) return;
        setLivro(livro);

        const prefs = lerPreferencias();
        const rendicao = livro.renderTo(areaRef.current, {
          width: "100%",
          height: "100%",
          // Rolando: os capítulos um embaixo do outro, sem páginas.
          ...(prefs.rolagemEpub
            ? { manager: "continuous", flow: "scrolled" }
            : { spread: prefs.duasEpub ? "always" : "none" }),
          // Sem allow-scripts no sandbox do iframe, o epub.js nunca conclui
          // o carregamento da página e display() fica pendente para sempre.
          allowScriptedContent: true,
        });
        rendicaoRef.current = rendicao;

        // Em páginas, a roda vira a página. A roda gira dentro do iframe do
        // livro, onde a janela não ouve: cada página carregada ganha o seu.
        if (!prefs.rolagemEpub) {
          const roda = criarRoda((d) => (d > 0 ? rendicao.next() : rendicao.prev()));
          rodaRef.current = roda;
          rendicao.hooks.content.register((contents: Contents) => {
            contents.document.addEventListener("wheel", roda, { passive: true });
          });
        } else {
          rodaRef.current = null;
        }

        setFonte(prefs.fonte);
        setTema(prefs.tema);
        setFoco(prefs.foco);
        setDuas(prefs.duasEpub);
        setRolagem(prefs.rolagemEpub);
        setLetra(prefs.letra);
        setEntrelinha(prefs.entrelinha);
        setMargem(prefs.margem);
        setAlinhamento(prefs.alinhamento);
        setPeso(prefs.peso);
        setProgresso(prefs.progresso);
        aplicarEstilo(rendicao, prefs.fonte, prefs.tema);
        // Livro que fixa a entrelinha no parágrafo ignoraria a escolhida:
        // o parágrafo passa a herdar a do <body>.
        rendicao.themes.default({
          "p, li, blockquote": { "line-height": "inherit !important" },
          // Rolando, o iframe tem a altura do conteúdo: limite em vh (o da
          // capa é 92vh) encolhe a imagem até virar um ícone. Vai a da janela.
          ...(prefs.rolagemEpub && {
            img: { "max-height": `${Math.round(window.innerHeight * 0.85)}px !important` },
          }),
        });
        aplicarTexto(rendicao, prefs);

        const comparar = (a: string, b: string) => new Cfi().compare(a, b);
        rendicao.on("relocated", (novo: Local) => {
          setLocal(novo);
          setBolha(null);
          setImpressa(paginaImpressa(rendicao, novo, comparar));
          const cfi = novo.start.cfi;
          posicaoRef.current = cfi;
          const fracao = livroRef.current?.locations.length()
            ? (livroRef.current?.locations.percentageFromCfi(cfi) ?? 0)
            : null;
          if (fracao !== null) {
            setPercentual(fracao);
            salvarProgresso(id, { location: cfi, percent: fracao });
          }
        });

        try {
          await rendicao.display(posicaoRef.current ?? posicaoSalva ?? undefined);
        } catch {
          // A posição salva não existe mais (e-book refeito com outra
          // estrutura, por exemplo): abre no começo em vez de falhar.
          await rendicao.display();
        }
        if (!ativo) return;
        setCarregando(false);

        setSumario(
          achatarSumario(
            livro.navigation?.toc as unknown as {
              label: string;
              href: string;
            }[],
          ),
        );

        // As localizações permitem converter a posição atual em percentual;
        // antes disso o percentual sairia sempre zero.
        await livro.locations.generate(1000);
        if (!ativo) return;
        const porSecao = new Map<number, number>();
        for (let i = 0; i < livro.locations.length(); i++) {
          const secao = new Cfi(livro.locations.cfiFromLocation(i) as unknown as string).spinePos;
          porSecao.set(secao, (porSecao.get(secao) ?? 0) + 1);
        }
        locaisPorSecao.current = porSecao;
        setLocalizacoesProntas(true);

        // Marca "lida agora" sem mexer na posição.
        salvarProgresso(id, {});
        const atual = rendicao.currentLocation() as unknown as Local;
        if (atual?.start) {
          setPercentual(livro.locations.percentageFromCfi(atual.start.cfi));
        }
      } catch (e) {
        console.error("Falha ao abrir EPUB:", e);
        if (ativo) {
          setErro("Não foi possível abrir este EPUB.");
          setCarregando(false);
        }
      }
    })();

    return () => {
      ativo = false;
      rendicaoRef.current?.destroy();
      rendicaoRef.current = null;
      livroRef.current?.destroy();
      livroRef.current = null;
    };
  }, [id, posicaoSalva, versao]);

  /* ---------------- anotações salvas ---------------- */

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [m, g] = await Promise.all([
        fetch(`/api/livros/${id}/marcadores`).then((r) => r.json()),
        listarGrifos(id),
      ]).catch(() => [[], []]);
      if (!vivo) return;
      setMarcadores(m);
      setGrifos(g);
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  /// O retângulo de um trecho do livro na janela: o trecho vive dentro do
  /// iframe do epub.js, então soma a posição do iframe.
  const retanguloDoCfi = useCallback((cfi: string) => {
    try {
      const range = rendicaoRef.current?.getRange(cfi);
      if (!range) return null;
      const r = range.getBoundingClientRect();
      const quadro = range.startContainer.ownerDocument?.defaultView
        ?.frameElement as HTMLElement | null;
      const q = quadro?.getBoundingClientRect() ?? new DOMRect();
      return new DOMRect(q.left + r.left, q.top + r.top, r.width, r.height);
    } catch {
      return null;
    }
  }, []);

  // Pinta os grifos. Refaz tudo quando a lista ou o tema mudam: trocar a
  // cor de um grifo é tirar a marca e pôr outra.
  const grifosRef = useRef(grifos);
  useEffect(() => {
    grifosRef.current = grifos;
  }, [grifos]);

  useEffect(() => {
    const rendicao = rendicaoRef.current;
    if (!rendicao || carregando) return;

    for (const g of grifos) {
      try {
        // A cor pode ter mudado entre grifo e nota sem grifo: tira as duas.
        tirarMarca(rendicao, g.location);
        const nota = g.color === "nota";
        rendicao.annotations.add(
          nota ? "underline" : "highlight",
          g.location,
          { id: g.id },
          () => {
            const atual = grifosRef.current.find((x) => x.id === g.id);
            const ancora = retanguloDoCfi(g.location);
            if (!atual || !ancora) return;
            bolhaAbertaEm.current = Date.now();
            setBolha({ tipo: "grifo", grifo: atual, ancora });
          },
          "grifo",
          nota
            ? {
                stroke: TRACO_NOTA,
                "stroke-opacity": "0.8",
                "stroke-width": "1.5",
                "stroke-dasharray": "2 2",
              }
            : {
                fill: FUNDO[g.color],
                "fill-opacity": tema === "escuro" ? "0.35" : "0.55",
                "mix-blend-mode": tema === "escuro" ? "screen" : "multiply",
              },
        );
      } catch {
        // CFI de um grifo antigo pode não resolver nesta renderização.
      }
    }
  }, [grifos, carregando, tema, retanguloDoCfi]);

  /* ---------------- seleção de texto ---------------- */

  useEffect(() => {
    const rendicao = rendicaoRef.current;
    if (!rendicao || carregando) return;

    function aoSelecionar(cfiRange: string, contents: Contents) {
      const selecao = contents.window.getSelection();
      const texto = selecao?.toString().replace(/\s+/g, " ").trim();
      if (!selecao || !texto || !selecao.rangeCount) return;
      const r = selecao.getRangeAt(0).getBoundingClientRect();
      const quadro = contents.window.frameElement as HTMLElement | null;
      const q = quadro?.getBoundingClientRect() ?? new DOMRect();
      bolhaAbertaEm.current = Date.now();
      setBolha({
        tipo: "selecao",
        cfi: cfiRange,
        texto,
        ancora: new DOMRect(q.left + r.left, q.top + r.top, r.width, r.height),
      });
    }

    // Clique no livro fecha a bolha — menos o próprio clique que a abriu.
    function aoClicar() {
      if (Date.now() - bolhaAbertaEm.current > 350) setBolha(null);
    }

    // O "selected" do epub.js espera 250 ms parado antes de avisar, e a bolha
    // vinha atrasada. Ao soltar o mouse ela abre na hora; ao apertar de novo,
    // some na hora. O "selected" fica para a seleção feita pelo teclado.
    function ligar(contents: Contents) {
      const doc = contents.document;
      if (doc.documentElement.dataset.bolhaLigada) return;
      doc.documentElement.dataset.bolhaLigada = "1";
      doc.addEventListener("mousedown", () => setBolha(null));
      doc.addEventListener("mouseup", () => {
        const selecao = contents.window.getSelection();
        if (!selecao || selecao.isCollapsed || !selecao.rangeCount) return;
        aoSelecionar(contents.cfiFromRange(selecao.getRangeAt(0)), contents);
      });
    }
    (rendicao.getContents() as unknown as Contents[]).forEach(ligar);
    rendicao.hooks.content.register(ligar);

    rendicao.on("selected", aoSelecionar);
    rendicao.on("click", aoClicar);
    return () => {
      rendicao.hooks.content.deregister(ligar);
      rendicao.off("selected", aoSelecionar);
      rendicao.off("click", aoClicar);
    };
  }, [carregando]);

  /* ---------------- aparência ---------------- */

  /// `null` volta ao tamanho padrão (Ctrl 0).
  const mudarFonte = useCallback(
    (delta: number | null) => {
      const novo =
        delta === null ? 100 : Math.min(Math.max(fonte + delta, 60), 220);
      setFonte(novo);
      gravarPreferencias({ fonte: novo, tema });
      if (rendicaoRef.current) aplicarEstilo(rendicaoRef.current, novo, tema);
    },
    [fonte, tema],
  );

  function mudarTema(novo: Tema) {
    setTema(novo);
    gravarPreferencias({ fonte, tema: novo });
    if (rendicaoRef.current) aplicarEstilo(rendicaoRef.current, fonte, novo);
  }

  // Parte do que está gravado, não do estado: dois cliques seguidos antes
  // de renderizar não desfazem um ao outro.
  function mudarTexto(mudanca: Partial<JeitoDoTexto>) {
    gravarPreferencias(mudanca);
    const novo = lerPreferencias();
    setLetra(novo.letra);
    setEntrelinha(novo.entrelinha);
    setAlinhamento(novo.alinhamento);
    setPeso(novo.peso);
    if (rendicaoRef.current) aplicarTexto(rendicaoRef.current, novo);
  }

  function mudarMargem(valor: Margem) {
    setMargem(valor);
    gravarPreferencias({ margem: valor });
  }

  // A área do texto mudou de tamanho — margem, uma ou duas páginas, gaveta
  // abrindo do lado, janela: o epub.js só mede quando a janela muda, então
  // um observador avisa (com folga de um quadro, para não refazer a página
  // a cada pixel de uma animação).
  useEffect(() => {
    const area = areaRef.current;
    if (!area || carregando) return;
    let espera = 0;
    let ultima = { l: area.clientWidth, a: area.clientHeight };
    const observador = new ResizeObserver(() => {
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        const l = area.clientWidth;
        const a = area.clientHeight;
        if (l === ultima.l && a === ultima.a) return;
        ultima = { l, a };
        const rendicao = rendicaoRef.current;
        const onde = posicaoRef.current;
        try {
          // Sem medidas: o epub.js mede a área sozinho, como faz quando a
          // janela muda. Com número, ele guardava aquela largura para sempre.
          const remedir = rendicao?.resize as unknown as (() => void) | undefined;
          remedir?.call(rendicao);
          // E volta ao mesmo trecho: sem isso a página às vezes ficava
          // cortada entre duas colunas.
          if (onde) window.setTimeout(() => rendicao?.display(onde), 60);
        } catch {
          // ainda não desenhou nada
        }
      }, 120);
    });
    observador.observe(area);
    return () => {
      window.clearTimeout(espera);
      observador.disconnect();
    };
  }, [carregando]);

  function mudarModo(modo: string) {
    const rolando = modo === "rolagem";
    if (rolando !== rolagem) {
      // Entre páginas e rolagem o epub.js precisa de outra rendição: refaz,
      // voltando ao mesmo ponto do livro.
      gravarPreferencias({ rolagemEpub: rolando, ...(rolando ? {} : { duasEpub: modo === "duas" }) });
      if (!rolando) setDuas(modo === "duas");
      setRolagem(rolando);
      setCarregando(true);
      setVersao((v) => v + 1);
      return;
    }
    if (rolando) return;
    const valor = modo === "duas";
    setDuas(valor);
    gravarPreferencias({ duasEpub: valor });
    rendicaoRef.current?.spread(valor ? "always" : "none");
  }

  /* ---------------- navegação ---------------- */

  const anterior = useCallback(() => rendicaoRef.current?.prev(), []);
  const proxima = useCallback(() => rendicaoRef.current?.next(), []);

  const rotuloPorcento = useCallback(
    (fracao: number | null) =>
      fracao === null ? "aqui" : `${Math.round(fracao * 100)}%`,
    [],
  );

  /// `salto`: veio do sumário, da busca, do caderno ou da barra — guarda de
  /// onde saiu para o "voltar" do rodapé.
  const irPara = useCallback(
    (alvo: string, salto = false) => {
      if (salto && local) {
        setRetorno({ cfi: local.start.cfi, rotulo: rotuloPorcento(percentual) });
      }
      setBolha(null);
      rendicaoRef.current?.display(alvo);
    },
    [local, percentual, rotuloPorcento],
  );

  const ouvir = useOuvir({ rendicaoRef, livroRef, lingua });

  const barrasFixas =
    menu ||
    carregando ||
    gavetaEsquerda !== null ||
    gavetaDireita !== null;
  const barras = useBarras(foco, barrasFixas);
  const aoMoverBarras = barras.aoMover;

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      // Num EPUB o texto reflui, então o "zoom" de Ctrl + e Ctrl − é o
      // tamanho da letra — e não o zoom do navegador, que encolheria a
      // interface inteira junto.
      if (evento.ctrlKey || evento.metaKey) {
        if (evento.key === "=" || evento.key === "+") {
          evento.preventDefault();
          mudarFonte(10);
        } else if (evento.key === "-" || evento.key === "_") {
          evento.preventDefault();
          mudarFonte(-10);
        } else if (evento.key === "0") {
          evento.preventDefault();
          mudarFonte(null);
        }
        return;
      }

      const alvo = evento.target as HTMLElement | null;
      if (alvo?.tagName === "INPUT" || alvo?.tagName === "TEXTAREA") return;
      if (evento.key === "Escape") {
        setBolha(null);
        setMenu(false);
      }
      if (evento.key === "ArrowLeft") anterior();
      if (evento.key === "ArrowRight") proxima();
      // Em páginas, as teclas de descer também viram a página. Rolando,
      // elas rolam sozinhas.
      if (!rolagem && (evento.key === "ArrowDown" || evento.key === "PageDown")) proxima();
      if (!rolagem && (evento.key === "ArrowUp" || evento.key === "PageUp")) anterior();
    }

    // O mouse dentro do livro também acorda as barras; a altura vem do
    // iframe e é convertida para a da janela.
    function aoMover(evento: MouseEvent) {
      const quadro = (evento.view as Window | null)?.frameElement as HTMLElement | null;
      const topo = quadro?.getBoundingClientRect().top ?? 0;
      aoMoverBarras(evento.clientY + topo);
    }

    window.addEventListener("keydown", aoTeclar);
    // Com o foco dentro do livro, as teclas nascem no iframe do epub.js e
    // não chegam à janela; a rendição as repassa.
    const rendicao = carregando ? null : rendicaoRef.current;
    rendicao?.on("keydown", aoTeclar);
    rendicao?.on("mousemove", aoMover);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      rendicao?.off("keydown", aoTeclar);
      rendicao?.off("mousemove", aoMover);
    };
  }, [anterior, proxima, mudarFonte, carregando, aoMoverBarras, rolagem]);

  // No toque: deslizar para o lado vira a página; tocar mostra ou esconde as
  // barras. Tocar na borda não vira mais — virava sem querer, segurando o
  // celular. Só em tela de toque: no computador, clicar é para selecionar.
  const alternarBarras = barras.alternar;
  useEffect(() => {
    const rendicao = carregando ? null : rendicaoRef.current;
    if (!rendicao || !window.matchMedia("(pointer: coarse)").matches) return;
    let inicio: { x: number; y: number; t: number } | null = null;

    function aoTocar(e: TouchEvent) {
      const t = e.changedTouches[0];
      inicio = t ? { x: t.screenX, y: t.screenY, t: Date.now() } : null;
    }
    function aoSoltar(e: TouchEvent) {
      const t = e.changedTouches[0];
      if (!t || !inicio || rolagem) return;
      const dx = t.screenX - inicio.x;
      const dy = t.screenY - inicio.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - inicio.t < 800) {
        if (dx < 0) proxima();
        else anterior();
      }
      inicio = null;
    }
    function aoClicar(e: MouseEvent) {
      const janela = e.view as Window | null;
      if (janela?.getSelection()?.toString()) return;
      // O alvo pode ser um nó de texto, que não tem `closest`.
      const alvo = e.target as Node | null;
      const elemento = alvo?.nodeType === 1 ? (alvo as Element) : (alvo?.parentElement ?? null);
      if (elemento?.closest("a")) return;
      alternarBarras();
    }

    rendicao.on("touchstart", aoTocar);
    rendicao.on("touchend", aoSoltar);
    rendicao.on("click", aoClicar);
    return () => {
      rendicao.off("touchstart", aoTocar);
      rendicao.off("touchend", aoSoltar);
      rendicao.off("click", aoClicar);
    };
  }, [carregando, rolagem, anterior, proxima, alternarBarras]);

  /* ---------------- capítulo e tempo ---------------- */

  const capitulo = useMemo(() => {
    if (!local) return null;
    const aqui = semAncora(local.start.href);
    const item = sumario.find((s) => semAncora(s.href).endsWith(aqui) || aqui.endsWith(semAncora(s.href)));
    return item?.label ?? null;
  }, [local, sumario]);

  const segundosPorPagina = useTempo(
    id,
    local
      ? { secao: local.start.href, indice: local.start.displayed.page }
      : null,
  );
  // Tempo que falta no livro: as localizações que faltam, convertidas em
  // páginas pela proporção do capítulo atual (páginas ÷ localizações dele).
  let restanteLivro: string | null = null;
  // `livro.locations` some quando o epub.js destrói o livro (ao trocar para
  // rolagem, por exemplo) e o estado ainda aponta para o antigo.
  if (local && localizacoesProntas && livro?.locations) {
    const doCapitulo = locaisPorSecao.current.get(local.start.index);
    const atual = livro.locations.locationFromCfi(local.start.cfi) as unknown as number;
    if (doCapitulo && atual >= 0) {
      const faltam = livro.locations.length() - atual;
      restanteLivro = tempoRestante(
        Math.round((faltam * local.start.displayed.total) / doCapitulo),
        segundosPorPagina,
      );
    }
  }

  const restante = local
    ? tempoRestante(
        local.start.displayed.total - local.start.displayed.page + 1,
        segundosPorPagina,
      )
    : null;

  /* ---------------- marcadores ---------------- */

  /// Um marcador está "aqui" se cai entre o começo e o fim da página à vista.
  const marcadorAqui = useMemo(() => {
    if (!local) return null;
    return (
      marcadores.find((m) => {
        if (m.location === local.start.cfi) return true;
        if (!compararCfi) return false;
        try {
          return (
            compararCfi(m.location, local.start.cfi) >= 0 &&
            compararCfi(m.location, local.end.cfi) <= 0
          );
        } catch {
          return false;
        }
      }) ?? null
    );
  }, [marcadores, local, compararCfi]);

  async function alternarMarcador() {
    if (marcadorAqui) {
      setMarcadores((atuais) => atuais.filter((m) => m.id !== marcadorAqui.id));
      await fetch(`/api/marcadores/${marcadorAqui.id}`, { method: "DELETE" });
      return;
    }
    if (!local) return;
    const resposta = await fetch(`/api/livros/${id}/marcadores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: local.start.cfi,
        label: [rotuloPorcento(percentual), capitulo].filter(Boolean).join(" · "),
      }),
    });
    if (resposta.ok) {
      const novo = await resposta.json();
      setMarcadores((atuais) => [...atuais, novo]);
    }
  }

  /* ---------------- grifos ---------------- */

  const porcentoDoGrifo = useCallback(
    (g: Grifo) => {
      if (!localizacoesProntas || !livro) return null;
      try {
        return livro.locations.percentageFromCfi(g.location);
      } catch {
        return null;
      }
    },
    [localizacoesProntas, livro],
  );

  const grifosOrdenados = useMemo(
    () =>
      [...grifos].sort(
        (a, b) => (porcentoDoGrifo(a) ?? 0) - (porcentoDoGrifo(b) ?? 0),
      ),
    [grifos, porcentoDoGrifo],
  );

  const rotuloDoGrifo = (g: Grifo) => {
    const p = porcentoDoGrifo(g);
    return p === null ? "no livro" : `${Math.round(p * 100)}% do livro`;
  };

  async function grifar(cor: Cor) {
    if (!bolha) return;
    if (bolha.tipo === "grifo") {
      const g = bolha.grifo;
      setGrifos((atuais) => atuais.map((x) => (x.id === g.id ? { ...x, color: cor } : x)));
      setBolha(null);
      await atualizarGrifo(g.id, { color: cor });
      return;
    }
    const { cfi, texto } = bolha;
    setBolha(null);
    limparSelecao();
    const novo = await criarGrifo(id, { location: cfi, texto, color: cor });
    if (novo) setGrifos((atuais) => [...atuais, novo]);
  }

  async function anotar() {
    if (!bolha) return;
    const ancora = bolha.ancora;
    if (bolha.tipo === "grifo") {
      setNota({ grifo: bolha.grifo, ancora });
      setBolha(null);
      return;
    }
    // Nota sozinha, sem tinta: para grifar também, é só escolher a cor.
    const { cfi, texto } = bolha;
    setBolha(null);
    limparSelecao();
    setNota({ grifo: notaNova(cfi, texto), ancora });
  }

  function limparSelecao() {
    const conteudos = rendicaoRef.current?.getContents() as unknown as
      | Contents[]
      | Contents
      | undefined;
    const lista = Array.isArray(conteudos) ? conteudos : conteudos ? [conteudos] : [];
    for (const c of lista) c.window?.getSelection()?.removeAllRanges();
  }

  async function salvarNota(g: Grifo, texto: string) {
    if (!g.id) {
      if (!texto) return;
      const novo = await criarGrifo(id, {
        location: g.location,
        texto: g.texto,
        color: "nota",
        note: texto,
      });
      if (novo) setGrifos((atuais) => [...atuais, novo]);
      return;
    }
    // Nota sem grifo que ficou em branco não tem mais o que marcar.
    if (g.color === "nota" && !texto) {
      await removerGrifo(g);
      return;
    }
    setGrifos((atuais) =>
      atuais.map((x) => (x.id === g.id ? { ...x, note: texto || null } : x)),
    );
    await atualizarGrifo(g.id, { note: texto || null });
  }

  async function removerGrifo(g: Grifo) {
    setGrifos((atuais) => atuais.filter((x) => x.id !== g.id));
    setBolha(null);
    if (rendicaoRef.current) tirarMarca(rendicaoRef.current, g.location);
    await apagarGrifo(g.id);
  }

  const textoDaBolha = bolha
    ? bolha.tipo === "selecao"
      ? bolha.texto
      : bolha.grifo.texto
    : "";
  const palavraUnica =
    textoDaBolha && !/\s/.test(textoDaBolha) && textoDaBolha.length <= 40
      ? textoDaBolha
      : null;

  /* ---------------- busca no texto ---------------- */

  const achadosRef = useRef<string[]>([]);

  function limparAchados() {
    for (const cfi of achadosRef.current) {
      try {
        rendicaoRef.current?.annotations.remove(cfi, "highlight");
      } catch {
        // fora da renderização atual
      }
    }
    achadosRef.current = [];
  }

  async function buscar(evento: React.FormEvent) {
    evento.preventDefault();
    await buscarTermo(termo);
  }

  /// Busca no livro inteiro — pela caixa de busca, ou pelo "ver no livro"
  /// do X-Ray.
  async function buscarTermo(alvo: string) {
    const livro = livroRef.current;
    const limpo = alvo.trim();
    if (!livro || limpo.length < 2) return;

    setBuscando(true);
    setResultados([]);
    limparAchados();

    try {
      const itens = livro.spine as unknown as {
        spineItems: {
          load: (f: unknown) => Promise<unknown>;
          find: (t: string) => Resultado[];
          unload: () => void;
        }[];
      };

      const achados: Resultado[] = [];
      for (const item of itens.spineItems) {
        await item.load(livro.load.bind(livro));
        achados.push(...item.find(limpo));
        item.unload();
        if (achados.length > 150) break;
      }
      setResultados(achados);

      // Pinta as ocorrências, como no PDF.
      for (const r of achados) {
        try {
          rendicaoRef.current?.annotations.add("highlight", r.cfi, {}, undefined, "achado", {
            fill: "rgb(255, 170, 0)",
            "fill-opacity": "0.35",
            "mix-blend-mode": "multiply",
          });
          achadosRef.current.push(r.cfi);
        } catch {
          // ocorrência fora da renderização atual
        }
      }
    } finally {
      setBuscando(false);
    }
  }

  /* ---------------- parceiro ---------------- */

  const obterContexto = useCallback(async () => {
    const onde = [rotuloPorcento(percentual), capitulo].filter(Boolean).join(" · ");
    const rendicao = rendicaoRef.current;
    if (!rendicao || !local) return { onde, textoDaPagina: null };
    try {
      const inicio = rendicao.getRange(local.start.cfi);
      const fim = rendicao.getRange(local.end.cfi);
      const range = inicio.startContainer.ownerDocument!.createRange();
      range.setStart(inicio.startContainer, inicio.startOffset);
      range.setEnd(fim.endContainer, fim.endOffset);
      const texto = range.toString().replace(/\s+\n/g, "\n").trim();
      if (texto.length > 200) return { onde, textoDaPagina: texto };
    } catch {
      // a página atravessa duas seções: cai no texto da seção
    }
    const doc = rendicao.getRange(local.start.cfi)?.startContainer.ownerDocument;
    return { onde, textoDaPagina: doc?.body?.innerText.slice(0, 8000) ?? null };
  }, [local, percentual, capitulo, rotuloPorcento]);

  function perguntarSobre(trecho: string) {
    setTrechoParceiro(trecho);
    setGavetaDireita("parceiro");
    setBolha(null);
    setDicionario(null);
  }

  /* ---------------- barra ---------------- */

  const botoes: BotaoBarra[] = [
    {
      id: "sumario",
      rotulo: "Sumário e marcadores",
      icone: <PanelLeft className="size-[18px]" />,
      ativo: gavetaEsquerda !== null && gavetaEsquerda !== "busca",
      aoClicar: () =>
        setGavetaEsquerda((g) => (g && g !== "busca" ? null : "sumario")),
    },
    {
      id: "busca",
      rotulo: "Buscar no livro",
      icone: <Search className="size-[18px]" />,
      ativo: gavetaEsquerda === "busca",
      aoClicar: () => setGavetaEsquerda((g) => (g === "busca" ? null : "busca")),
    },
    {
      id: "marcador",
      rotulo: marcadorAqui ? "Tirar o marcador daqui" : "Marcar esta página",
      icone: (
        <Bookmark className="size-[18px]" fill={marcadorAqui ? "currentColor" : "none"} />
      ),
      tipo: "alternar",
      ativo: Boolean(marcadorAqui),
      aoClicar: alternarMarcador,
    },
    {
      id: "caderno",
      rotulo: "Caderno: grifos e notas",
      icone: <NotebookPen className="size-[18px]" />,
      ativo: gavetaDireita === "caderno",
      aoClicar: () => setGavetaDireita((g) => (g === "caderno" ? null : "caderno")),
    },
    {
      id: "estudar",
      rotulo: "Estudar este livro",
      icone: <GraduationCap className="size-[18px]" />,
      principal: true,
      aoClicar: () => router.push(`/estudo/${id}`),
    },
    {
      id: "parceiro",
      rotulo: "Parceiro de leitura: converse sobre o livro",
      icone: <MessagesSquare className="size-[18px]" />,
      principal: true,
      ativo: gavetaDireita === "parceiro",
      aoClicar: () => setGavetaDireita((g) => (g === "parceiro" ? null : "parceiro")),
    },
    ...(pdfDeOrigem
      ? [
          {
            id: "pdf",
            rotulo: impressa ? `Ver a pág. ${impressa.pagina} no PDF original` : "Ver no PDF original",
            icone: <FileText className="size-[18px]" />,
            aoClicar: () =>
              router.push(`/ler/${pdfDeOrigem}${impressa ? `?p=${impressa.pagina}` : ""}`),
          },
        ]
      : []),
    ...(ouvir.disponivel
      ? [
          {
            id: "ouvir",
            rotulo: ouvir.estado === "parado" ? "Ouvir: ler em voz alta" : "Parar a leitura em voz alta",
            icone: <Headphones className="size-[18px]" />,
            tipo: "alternar" as const,
            ativo: ouvir.estado !== "parado",
            // Lendo em voz alta, o botão de parar fica à mostra.
            principal: ouvir.estado !== "parado",
            aoClicar: ouvir.estado === "parado" ? ouvir.comecar : ouvir.parar,
          },
        ]
      : []),
    {
      id: "aparencia",
      rotulo: "Aparência: letra, tamanho e fundo",
      icone: <Type className="size-[18px]" />,
      principal: true,
      ativo: menu,
      aoClicar: () => setMenu((m) => !m),
    },
  ];

  const porcentagem = percentual === null ? null : Math.round(percentual * 100);
  const noCapitulo = local
    ? `pág. ${local.start.displayed.page} de ${local.start.displayed.total} no capítulo`
    : "";

  // O que a pílula de baixo mostra; um toque troca, na ordem do Kindle.
  const opcoesProgresso: Progresso[] = ["capitulo", "livro", "pagina", ...(impressa ? ["impressa" as const] : [])];
  const modoProgresso = opcoesProgresso.includes(progresso) ? progresso : "capitulo";
  const pct = porcentagem === null ? null : `${porcentagem}%`;
  const rodape: { rotulo: string; detalhe: string | null } =
    modoProgresso === "livro"
      ? { rotulo: pct ?? noCapitulo, detalhe: restanteLivro ? `${restanteLivro} no livro` : null }
      : modoProgresso === "pagina"
        ? { rotulo: noCapitulo || " ", detalhe: null }
        : modoProgresso === "impressa" && impressa
          ? { rotulo: `pág. ${impressa.pagina} de ${impressa.total}`, detalhe: pct }
          : {
              rotulo: pct ?? (noCapitulo || " "),
              detalhe: restante ? `${restante} no capítulo` : pct === null ? null : noCapitulo,
            };
  function trocarProgresso() {
    const proximo = opcoesProgresso[(opcoesProgresso.indexOf(modoProgresso) + 1) % opcoesProgresso.length];
    setProgresso(proximo);
    gravarPreferencias({ progresso: proximo });
  }

  return (
    <div className={`leitor leitor-${tema}`}>
      <Barra
        titulo={titulo}
        autor={autor}
        onde={capitulo}
        botoes={botoes}
        visivel={barras.visiveis}
        segurar={barras.segurar}
        fixar={{
          fixadas: !foco,
          alternar: () => {
            setFoco(!foco);
            gravarPreferencias({ foco: !foco });
          },
        }}
      />

      {menu && (
        <>
          <button
            type="button"
            aria-label="Fechar menu"
            className="fixed inset-0 z-35 cursor-default"
            onClick={() => setMenu(false)}
          />
          <Aparencia
            tema={tema}
            aoTema={mudarTema}
            tamanho={{
              rotulo: "Tamanho",
              valor: `${fonte}%`,
              diminuir: () => mudarFonte(-10),
              aumentar: () => mudarFonte(10),
              dica: "Ctrl + / Ctrl −",
            }}
            texto={{
              letra,
              aoLetra: (v) => mudarTexto({ letra: v }),
              entrelinha,
              aoEntrelinha: (v) => mudarTexto({ entrelinha: v }),
              margem,
              aoMargem: mudarMargem,
              alinhamento,
              aoAlinhamento: (v) => mudarTexto({ alinhamento: v }),
              peso,
              aoPeso: (v) => mudarTexto({ peso: v }),
            }}
            modos={{
              atual: rolagem ? "rolagem" : duas ? "duas" : "uma",
              opcoes: [
                { valor: "rolagem", rotulo: "Rolando" },
                { valor: "uma", rotulo: "1 página" },
                { valor: "duas", rotulo: "2 páginas" },
              ],
              aoMudar: mudarModo,
            }}
            foco={foco}
            aoFoco={(v) => {
              setFoco(v);
              gravarPreferencias({ foco: v });
            }}
          />
        </>
      )}

      <div className="flex min-h-0 flex-1">
        {gavetaEsquerda && (
          <Gaveta
            lado="esquerda"
            titulo={gavetaEsquerda === "busca" ? "buscar" : "navegar"}
            fechar={() => setGavetaEsquerda(null)}
          >
            {gavetaEsquerda === "busca" ? (
              <>
                <form onSubmit={buscar} className="mb-3 flex gap-1.5">
                  <input
                    autoFocus
                    value={termo}
                    onChange={(e) => setTermo(e.target.value)}
                    placeholder="Palavra ou frase"
                    aria-label="Buscar no livro"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-(--l-fio) bg-transparent px-3 text-[13px] outline-none focus:border-(--acento)"
                  />
                  {resultados && (
                    <button
                      type="button"
                      onClick={() => {
                        setTermo("");
                        setResultados(null);
                        limparAchados();
                      }}
                      className="rounded-lg px-2 text-[12px] text-(--l-tinta-2) hover:bg-(--l-realce)"
                    >
                      Limpar
                    </button>
                  )}
                </form>
                {buscando && <p className="text-[12.5px] text-(--l-tinta-2)">Procurando…</p>}
                {!buscando && resultados && (
                  <p className="mb-2 text-[12px] text-(--l-tinta-2)">
                    {resultados.length === 0
                      ? "Nada encontrado."
                      : `${resultados.length} ${resultados.length === 1 ? "ocorrência" : "ocorrências"} — pintadas de laranja no texto`}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {resultados?.map((r, i) => (
                    <ItemGaveta key={`${r.cfi}-${i}`} aoClicar={() => irPara(r.cfi, true)}>
                      <span className="text-[12.5px]">…{r.excerpt.trim()}…</span>
                    </ItemGaveta>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <Abas
                  abas={[
                    { valor: "sumario", rotulo: "Sumário" },
                    { valor: "marcadores", rotulo: "Marcadores" },
                    { valor: "palavras", rotulo: "Palavras" },
                    { valor: "xray", rotulo: "X-Ray" },
                  ]}
                  atual={gavetaEsquerda}
                  aoMudar={(v) => setGavetaEsquerda(v)}
                />
                {gavetaEsquerda === "sumario" &&
                  (sumario.length === 0 ? (
                    <p className="text-[13px] text-(--l-tinta-2)">Este livro não traz sumário.</p>
                  ) : (
                    <ul className="space-y-0.5">
                      {sumario.map((item, i) => (
                        <ItemGaveta
                          key={`${item.href}-${i}`}
                          recuo={item.nivel}
                          ativo={item.label === capitulo}
                          aoClicar={() => irPara(item.href, true)}
                        >
                          {item.label}
                        </ItemGaveta>
                      ))}
                    </ul>
                  ))}
                {gavetaEsquerda === "xray" && (
                  <Xray
                    livroId={id}
                    aoBuscar={(t) => {
                      setTermo(t);
                      setGavetaEsquerda("busca");
                      buscarTermo(t);
                    }}
                  />
                )}
                {gavetaEsquerda === "palavras" && (
                  <Vocabulario livroId={id} irPara={(cfi) => irPara(cfi, true)} />
                )}
                {gavetaEsquerda === "marcadores" &&
                  (marcadores.length === 0 ? (
                    <p className="text-[13px] text-(--l-tinta-2)">
                      Nenhum marcador. O ícone de marcador, lá em cima, guarda
                      o ponto em que você está.
                    </p>
                  ) : (
                    <ul className="space-y-0.5">
                      {marcadores.map((m) => (
                        <ItemGaveta
                          key={m.id}
                          aoClicar={() => irPara(m.location, true)}
                          depois={
                            <button
                              type="button"
                              aria-label="Tirar marcador"
                              title="Tirar marcador"
                              onClick={async () => {
                                setMarcadores((a) => a.filter((x) => x.id !== m.id));
                                await fetch(`/api/marcadores/${m.id}`, { method: "DELETE" });
                              }}
                              className="leitor-icone size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          }
                        >
                          {m.label ?? "Marcador"}
                        </ItemGaveta>
                      ))}
                    </ul>
                  ))}
              </>
            )}
          </Gaveta>
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* A roda nas margens, fora do iframe do livro, também vira a página. */}
          <div
            className="leitor-palco"
            style={
              {
                "--coluna": `${COLUNAS[margem] * (duas && !rolagem ? 2 : 1)}px`,
              } as React.CSSProperties
            }
            onWheel={(e) => {
              if (rodaRef.current) return rodaRef.current(e);
              // Rolando, a roda nas margens rola o texto (no texto, rola sozinho).
              if (e.target !== e.currentTarget) return;
              areaRef.current
                ?.querySelector(".epub-container")
                ?.scrollBy(0, e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY);
            }}
          >
            {carregando && <p className="leitor-aviso">Abrindo livro…</p>}
            {erro && (
              <p className="leitor-aviso text-perigo" role="alert">
                {erro}
              </p>
            )}
            {/* A folha na cor do tema sobre a mesa cinza, como a página do PDF. */}
            <div className="leitor-folha" style={{ background: CORES_TEMA[tema].fundo }} />
            <div
              ref={areaRef}
              className={rolagem ? "leitor-area leitor-area-rolando" : "leitor-area"}
            />
          </div>

          <Ouvinte ouvir={ouvir} />
          <Rodape
            visivel={barras.visiveis}
            segurar={barras.segurar}
            rotulo={rodape.rotulo}
            detalhe={rodape.detalhe}
            aoTrocar={trocarProgresso}
            anterior={anterior}
            proxima={proxima}
            podeAnterior={!local?.atStart}
            podeProxima={!local?.atEnd}
            folhear={
              localizacoesProntas && percentual !== null
                ? {
                    min: 0,
                    max: 100,
                    valor: Math.round(percentual * 100),
                    previa: (v) => `${v}% do livro`,
                    aoSoltar: (v) => {
                      const cfi = livroRef.current?.locations.cfiFromPercentage(v / 100);
                      if (cfi) irPara(cfi, true);
                    },
                  }
                : null
            }
            retorno={
              retorno
                ? {
                    rotulo: `voltar pra ${retorno.rotulo}`,
                    voltar: () => {
                      rendicaoRef.current?.display(retorno.cfi);
                      setRetorno(null);
                    },
                    dispensar: () => setRetorno(null),
                  }
                : null
            }
          />
        </div>

        {gavetaDireita && (
          <Gaveta
            lado="direita"
            largura="w-96"
            rolagem={gavetaDireita !== "parceiro"}
            titulo={gavetaDireita === "caderno" ? "caderno do livro" : "parceiro de leitura"}
            fechar={() => setGavetaDireita(null)}
          >
            {gavetaDireita === "caderno" ? (
              <Caderno
                grifos={grifosOrdenados}
                rotulo={rotuloDoGrifo}
                irPara={(g) => irPara(g.location, true)}
                aoNota={salvarNota}
                aoApagar={removerGrifo}
                aoExportar={() =>
                  exportarCaderno(titulo, autor, grifosOrdenados, (g) => {
                    const r = rotuloDoGrifo(g);
                    return r.charAt(0).toUpperCase() + r.slice(1);
                  })
                }
              />
            ) : (
              <Parceiro
                endereco={`/api/livros/${id}/parceiro`}
                obterContexto={obterContexto}
                trecho={trechoParceiro}
                aoLimparTrecho={() => setTrechoParceiro(null)}
              />
            )}
          </Gaveta>
        )}
      </div>

      {bolha && (
        <Bolha
          ancora={bolha.ancora}
          corAtual={bolha.tipo === "grifo" ? bolha.grifo.color : undefined}
          aoCor={grifar}
          aoNota={anotar}
          aoDicionario={
            palavraUnica
              ? () => {
                  setDicionario({ palavra: palavraUnica, ancora: bolha.ancora });
                  // Guarda no Vocabulário, com a frase em que a palavra está.
                  if (bolha.tipo === "selecao") {
                    let frase: string | null = null;
                    try {
                      const range = rendicaoRef.current?.getRange(bolha.cfi);
                      if (range) frase = fraseDaSelecao(range);
                    } catch {
                      // sem frase, fica só a palavra
                    }
                    guardarPalavra(id, { palavra: palavraUnica, frase, location: bolha.cfi });
                  }
                  setBolha(null);
                }
              : undefined
          }
          aoTraduzir={() => {
            setTraducao({ texto: textoDaBolha, ancora: bolha.ancora });
            setBolha(null);
          }}
          aoPerguntar={() => perguntarSobre(textoDaBolha)}
          aoCopiar={() => {
            navigator.clipboard.writeText(textoDaBolha).catch(() => {});
            setBolha(null);
          }}
          aoApagar={bolha.tipo === "grifo" ? () => removerGrifo(bolha.grifo) : undefined}
        />
      )}

      {nota && (
        <EditorNota
          key={nota.grifo.id}
          ancora={nota.ancora}
          trecho={nota.grifo.texto}
          inicial={grifos.find((g) => g.id === nota.grifo.id)?.note ?? nota.grifo.note ?? ""}
          aoSalvar={(texto) => salvarNota(nota.grifo, texto)}
          aoFechar={() => setNota(null)}
        />
      )}

      {traducao && (
        <Traducao texto={traducao.texto} ancora={traducao.ancora} aoFechar={() => setTraducao(null)} />
      )}

      {dicionario && (
        <Dicionario
          palavra={dicionario.palavra}
          lingua={lingua}
          ancora={dicionario.ancora}
          aoFechar={() => setDicionario(null)}
          aoPerguntar={() =>
            perguntarSobre(`O que "${dicionario.palavra}" quer dizer neste trecho?`)
          }
          aoAchar={(definicao) => guardarPalavra(id, { palavra: dicionario.palavra, definicao })}
        />
      )}
    </div>
  );
}

/// Tira a marca de um grifo da renderização, seja tinta ou o traço da nota
/// sem grifo. O CFI pode já ter saído da tela — aí não há o que tirar.
function tirarMarca(rendicao: Rendition, cfi: string) {
  for (const tipo of ["highlight", "underline"]) {
    try {
      rendicao.annotations.remove(cfi, tipo);
    } catch {
      // fora da renderização atual
    }
  }
}
