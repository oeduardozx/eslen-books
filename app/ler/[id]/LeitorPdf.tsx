"use client";

import {
  BookOpenText,
  Bookmark,
  GraduationCap,
  Highlighter,
  MessagesSquare,
  NotebookPen,
  PanelLeft,
  Search,
  Trash2,
  Type,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { RECURSOS_PDF } from "@/lib/pdf-recursos";
import Aparencia from "./comum/Aparencia";
import {
  apagarGrifo,
  atualizarGrifo,
  criarGrifo,
  exportarCaderno,
  listarGrifos,
  notaNova,
  retangulos,
  type Cor,
  type Grifo,
  type Retangulo,
} from "./comum/anotacoes";
import Barra, { type BotaoBarra } from "./comum/Barra";
import Bolha from "./comum/Bolha";
import Caderno from "./comum/Caderno";
import Dicionario from "./comum/Dicionario";
import EditorNota from "./comum/EditorNota";
import Gaveta, { Abas, ItemGaveta } from "./comum/Gaveta";
import Parceiro, { type Foto } from "./comum/Parceiro";
import Rodape from "./comum/Rodape";
import Traducao from "./comum/Traducao";
import Vocabulario from "./comum/Vocabulario";
import Xray from "./comum/Xray";
import { fraseDaSelecao, guardarPalavra } from "./comum/palavras";
import { useBarras } from "./comum/useBarras";
import { tempoRestante, useTempo } from "./comum/useTempo";
import BandejaDesenho from "./pdf/BandejaDesenho";
import { destacarBusca, normalizar, trechoAchado } from "./pdf/busca";
import CamadaDesenho from "./pdf/CamadaDesenho";
import { CamadaGrifos, MarcasDeNota } from "./pdf/CamadaGrifos";
import {
  CANETAS,
  ESPESSURAS,
  VAZIO,
  type DesenhoPagina,
  type Ferramenta,
} from "./pdf/desenho";
import Miniaturas from "./pdf/Miniaturas";
import { salvarProgresso } from "./salvarProgresso";
import {
  gravarPreferencias,
  gravarZoom,
  lerPreferencias,
  lerZoom,
  proximoDegrau,
  ZOOM_MAX,
  ZOOM_MIN,
  type ModoPdf,
  type Tema,
} from "./preferencias";
import {
  proporcaoDaPagina,
  renderizarPagina,
  type PaginaRenderizada,
} from "./renderizarPagina";
import AvisoOcr from "./pdf/AvisoOcr";
import { AvisoEbook, useEbook } from "./pdf/Ebook";
import {
  carregarOcr,
  consultarOcr,
  iniciarOcr,
  type ConteudoOcr,
  type PaginaOcr,
} from "./pdf/ocr";
import { textoLegivel } from "@/lib/legibilidade";

type Pdfjs = typeof import("pdfjs-dist");

type Props = {
  id: string;
  titulo: string;
  autor: string | null;
  posicaoSalva: string | null;
  lingua: string | null;
  /// Veio de um link "p. N" de um artigo: abre nessa página e oferece
  /// voltar para onde a leitura estava.
  paginaCitada?: number | null;
};

type ItemSumario = { label: string; pagina: number; nivel: number };
type Marcador = { id: string; location: string; label: string | null };
type Resultado = { pagina: number; trecho: string };
type AbaEsquerda = "sumario" | "paginas" | "marcadores" | "palavras" | "xray" | "busca";

type BolhaAberta =
  | {
      tipo: "selecao";
      ancora: DOMRect;
      pagina: number;
      texto: string;
      rects: Retangulo[];
    }
  | { tipo: "grifo"; ancora: DOMRect; grifo: Grifo };

/// Quantas páginas antes e depois da visível ficam desenhadas no modo rolagem.
const VIZINHAS = 1;

/// Teto do ajuste automático à largura, o mesmo do leitor do Firefox: 125%
/// do tamanho real (pontos do PDF convertidos para pixels de tela, 96/72).
/// Sem teto, numa tela larga a página ocupava tudo — e abrir uma gaveta a
/// fazia encolher de uma vez. Com teto, sobra espaço dos lados e a gaveta
/// ocupa esse espaço sem mexer no tamanho da página.
const ESCALA_AUTOMATICA_MAX = 1.25 * (96 / 72);

/// O ponto da página que está no meio da tela, para devolvê-lo ao meio
/// depois que as páginas mudam de tamanho (zoom, janela, gaveta).
function pontoNoMeio(palco: HTMLElement, caixas: Map<number, HTMLDivElement>) {
  const centroY = palco.scrollTop + palco.clientHeight / 2;
  for (const [numero, caixa] of caixas) {
    const topo = caixa.offsetTop;
    if (centroY >= topo && centroY < topo + caixa.offsetHeight) {
      return {
        numero,
        fy: (centroY - topo) / caixa.offsetHeight,
        fx: (palco.scrollLeft + palco.clientWidth / 2) / Math.max(palco.scrollWidth, 1),
      };
    }
  }
  return null;
}

export default function LeitorPdf({
  id,
  titulo,
  autor,
  posicaoSalva,
  lingua,
  paginaCitada = null,
}: Props) {
  const router = useRouter();
  const palcoRef = useRef<HTMLDivElement>(null);
  const caixasRef = useRef(new Map<number, HTMLDivElement>());
  const desenhadasRef = useRef(new Map<number, PaginaRenderizada>());

  const pdfjsRef = useRef<Pdfjs | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const carregamentoRef = useRef<PDFDocumentLoadingTask | null>(null);

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const paginaSalva = Number(posicaoSalva) || 1;
  const [pagina, setPagina] = useState(paginaCitada ?? paginaSalva);
  const [total, setTotal] = useState(0);
  const [proporcao, setProporcao] = useState({ largura: 612, altura: 792 });
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [zoom, setZoom] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [tema, setTema] = useState<Tema>("claro");
  const [modo, setModo] = useState<ModoPdf>("rolagem");
  const [foco, setFoco] = useState(true);
  const [mao, setMao] = useState(false);
  /// Só a rolagem precisa descobrir o que está à vista; nos outros modos a
  /// resposta é a página atual (e a do lado), então ali é dado derivado.
  const [visiveis, setVisiveis] = useState<number[]>([]);

  const [gavetaEsquerda, setGavetaEsquerda] = useState<AbaEsquerda | null>(null);
  const [gavetaDireita, setGavetaDireita] = useState<"caderno" | "parceiro" | null>(
    null,
  );
  const [menu, setMenu] = useState(false);

  const [sumarioDoPdf, setSumario] = useState<ItemSumario[]>([]);

  /// Texto reconhecido por OCR, para PDF sem texto legível.
  const [ocr, setOcr] = useState<ConteudoOcr | null>(null);
  const [avisoOcrDispensado, setAvisoOcrDispensado] = useState(false);
  const ocrPaginas = useMemo(
    () => new Map<number, PaginaOcr>((ocr?.paginas ?? []).map((p) => [p.pagina, p])),
    [ocr?.paginas],
  );
  // PDF sem sumário: os capítulos que o servidor achou no texto.
  const capitulosOcr = ocr?.capitulos;
  const sumario = useMemo(
    () =>
      sumarioDoPdf.length
        ? sumarioDoPdf
        : (capitulosOcr ?? []).map((c) => ({ label: c.titulo, pagina: c.inicio, nivel: 0 })),
    [sumarioDoPdf, capitulosOcr],
  );
  const ocrPaginasRef = useRef(ocrPaginas);
  useEffect(() => {
    ocrPaginasRef.current = ocrPaginas;
  }, [ocrPaginas]);
  const [marcadores, setMarcadores] = useState<Marcador[]>([]);
  const [termo, setTermo] = useState("");
  const [termoAtivo, setTermoAtivo] = useState<string | null>(null);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [buscando, setBuscando] = useState(false);

  const [grifos, setGrifos] = useState<Grifo[]>([]);
  const [bolha, setBolha] = useState<BolhaAberta | null>(null);
  const [nota, setNota] = useState<{ grifo: Grifo; ancora: DOMRect } | null>(null);
  const [dicionario, setDicionario] = useState<{
    palavra: string;
    ancora: DOMRect;
  } | null>(null);
  const [traducao, setTraducao] = useState<{ texto: string; ancora: DOMRect } | null>(null);
  const [trechoParceiro, setTrechoParceiro] = useState<string | null>(null);
  const [retorno, setRetorno] = useState<number | null>(
    paginaCitada && paginaCitada !== paginaSalva ? paginaSalva : null,
  );

  const [desenhando, setDesenhando] = useState(false);
  const [ferramenta, setFerramenta] = useState<Ferramenta>({
    tipo: "caneta",
    cor: CANETAS[0].cor,
    espessura: ESPESSURAS[0].valor,
  });
  const [desenhos, setDesenhos] = useState<Map<number, DesenhoPagina>>(
    () => new Map(),
  );
  const [historico, setHistorico] = useState<
    { pagina: number; anterior: DesenhoPagina }[]
  >([]);
  const gravacoes = useRef(new Map<number, number>());

  useEffect(() => {
    const prefs = lerPreferencias();
    // localStorage não existe na renderização do servidor, então a preferência
    // só pode ser lida depois de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTema(prefs.tema);
    setModo(prefs.modoPdf);
    setFoco(prefs.foco);
    setMao(prefs.mao);
    setZoom(lerZoom(id));
  }, [id]);

  /* ---------------- zoom ---------------- */

  // Espelho do zoom para os ouvintes de teclado e roda, que vivem fora do
  // ciclo de renderização.
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  /// O ponto da página que estava no meio da tela antes do zoom, para
  /// continuar no meio depois. Sem isto, ampliar jogava a leitura para
  /// outra página, porque todas as alturas mudam de uma vez.
  const ancoraRef = useRef<{ numero: number; fy: number; fx: number } | null>(
    null,
  );

  const mudarZoom = useCallback(
    (calcular: (atual: number) => number) => {
      const novo = Math.min(
        Math.max(calcular(zoomRef.current), ZOOM_MIN),
        ZOOM_MAX,
      );
      if (Math.abs(novo - zoomRef.current) < 0.001) return;

      const palco = palcoRef.current;
      if (palco) ancoraRef.current = pontoNoMeio(palco, caixasRef.current);

      zoomRef.current = novo;
      setZoom(novo);
      gravarZoom(id, novo);
      setBolha(null);
    },
    [id],
  );

  /* ---------------- medida do palco ---------------- */

  const larguraMedida = useRef(0);

  useEffect(() => {
    const palco = palcoRef.current;
    if (!palco) return;

    function medir() {
      const estilo = getComputedStyle(palco!);
      const recuoX =
        parseFloat(estilo.paddingLeft) + parseFloat(estilo.paddingRight);
      const recuoY =
        parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom);

      const largura = Math.round(palco!.clientWidth - recuoX);
      const altura = Math.round(palco!.clientHeight - recuoY);

      // Mudou a largura (gaveta, janela): se a página mudar de tamanho por
      // isso, o ponto de leitura volta para o meio da tela.
      if (larguraMedida.current && larguraMedida.current !== largura) {
        ancoraRef.current = pontoNoMeio(palco!, caixasRef.current);
      }
      larguraMedida.current = largura;

      // Objeto novo a cada disparo re-executaria o desenho à toa.
      setArea((atual) =>
        atual.largura === largura && atual.altura === altura
          ? atual
          : { largura, altura },
      );
    }

    // Medida inicial explícita: o ResizeObserver não entrega a primeira
    // notificação de forma confiável quando o efeito remonta.
    medir();

    const observador = new ResizeObserver(medir);
    observador.observe(palco);
    return () => observador.disconnect();
  }, []);

  /* ---------------- carregamento do documento ---------------- */

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        pdfjsRef.current = pdfjs;

        const carregamento = pdfjs.getDocument({
          url: `/api/livros/${id}/arquivo`,
          ...RECURSOS_PDF,
        });
        carregamentoRef.current = carregamento;

        const documento = await carregamento.promise;
        if (!ativo) {
          carregamento.destroy();
          return;
        }

        docRef.current = documento;
        setProporcao(await proporcaoDaPagina(documento));
        if (!ativo) return;

        setDoc(documento);
        setTotal(documento.numPages);
        setCarregando(false);
        salvarProgresso(id, { totalPages: documento.numPages });

        await montarSumario(documento, () => ativo, setSumario);
      } catch {
        if (ativo) {
          setErro("Não foi possível abrir este PDF.");
          setCarregando(false);
        }
      }
    })();

    const desenhadas = desenhadasRef.current;
    return () => {
      ativo = false;
      for (const p of desenhadas.values()) p.cancelar();
      desenhadas.clear();
      carregamentoRef.current?.destroy();
      carregamentoRef.current = null;
      docRef.current = null;
    };
  }, [id]);

  /* ---------------- OCR ---------------- */

  useEffect(() => {
    let vivo = true;
    carregarOcr(id).then((c) => {
      if (vivo && c) setOcr(c);
    });
    return () => {
      vivo = false;
    };
  }, [id]);

  // Enquanto o servidor reconhece, só o progresso; no fim, o texto inteiro —
  // e as páginas à vista são redesenhadas com a camada de texto nova.
  const ocrRodando = Boolean(ocr?.rodando);
  useEffect(() => {
    if (!ocrRodando) return;
    const relogio = setInterval(async () => {
      const estado = await consultarOcr(id);
      if (!estado) return;
      if (estado.rodando) {
        setOcr((atual) => (atual ? { ...atual, ...estado } : atual));
      } else {
        const conteudo = await carregarOcr(id);
        if (conteudo) setOcr(conteudo);
      }
    }, 4000);
    return () => clearInterval(relogio);
  }, [ocrRodando, id]);

  async function reconhecerTexto() {
    const estado = await iniciarOcr(id);
    if (estado) {
      setOcr((atual) =>
        atual ? { ...atual, ...estado } : { ...estado, paginas: [], capitulos: [] },
      );
    }
  }

  /// O texto de uma página: o do OCR quando houver; senão o do PDF, desde
  /// que seja legível — texto embaralhado conta como página sem texto.
  const textoDe = useCallback(async (documento: PDFDocumentProxy, numero: number) => {
    const lido = ocrPaginasRef.current.get(numero);
    if (lido) return lido.texto;
    const texto = await textoDaPagina(documento, numero);
    return textoLegivel(texto) ? texto : "";
  }, []);

  // Marcadores, grifos e desenhos do livro.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [m, g, d] = await Promise.all([
        fetch(`/api/livros/${id}/marcadores`).then((r) => r.json()),
        listarGrifos(id),
        fetch(`/api/livros/${id}/desenhos`).then((r) => r.json()),
      ]).catch(() => [[], [], []]);
      if (!vivo) return;
      setMarcadores(m);
      setGrifos(g);
      setDesenhos(
        new Map(
          (d as { pagina: number; dados: DesenhoPagina }[]).map((x) => [
            x.pagina,
            x.dados,
          ]),
        ),
      );
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  /* ---------------- escala ---------------- */

  // Rolagem ajusta pela largura (a altura é infinita); página inteira ajusta
  // pelos dois lados, para caber sem rolar; duas páginas, pelas duas juntas.
  const escala =
    area.largura === 0 || area.altura === 0
      ? 0
      : (modo === "rolagem"
          ? Math.min(area.largura / proporcao.largura, ESCALA_AUTOMATICA_MAX)
          : modo === "duas"
            ? Math.min(
                area.largura / (proporcao.largura * 2 + 4),
                area.altura / proporcao.altura,
              )
            : Math.min(
                area.largura / proporcao.largura,
                area.altura / proporcao.altura,
              )) * zoom;

  // Depois que as páginas ganham o tamanho novo, e antes de pintar, põe de
  // volta no meio da tela o ponto que estava lá.
  useLayoutEffect(() => {
    const ancora = ancoraRef.current;
    const palco = palcoRef.current;
    if (!ancora || !palco) return;
    ancoraRef.current = null;

    const caixa = caixasRef.current.get(ancora.numero);
    if (!caixa) return;
    palco.scrollTop =
      caixa.offsetTop + ancora.fy * caixa.offsetHeight - palco.clientHeight / 2;
    palco.scrollLeft = ancora.fx * palco.scrollWidth - palco.clientWidth / 2;
  }, [escala]);

  /// Ao abrir o livro — e ao voltar para o modo rolando —, leva a rolagem até
  /// a página salva. Sem isto a leitura começava no topo, e o observador de
  /// páginas à vista gravava a página 1 por cima de onde você tinha parado.
  const posicionarRef = useRef(true);
  useLayoutEffect(() => {
    if (!posicionarRef.current || modo !== "rolagem") return;
    if (total === 0 || escala === 0) return;
    const caixa = caixasRef.current.get(pagina);
    const palco = palcoRef.current;
    if (!caixa || !palco) return;
    posicionarRef.current = false;
    palco.scrollTop =
      caixa.offsetTop - parseFloat(getComputedStyle(palco).paddingTop);
  }, [modo, total, escala, pagina]);

  /* ---------------- quais páginas desenhar ---------------- */

  const passo = modo === "duas" ? 2 : 1;

  const numeros = useMemo(
    () =>
      modo === "rolagem"
        ? Array.from({ length: total }, (_, i) => i + 1)
        : modo === "duas"
          ? [pagina, pagina + 1].filter((n) => n <= Math.max(total, 1))
          : [pagina],
    [modo, total, pagina],
  );

  const ativas = useMemo(
    () => (modo === "rolagem" ? visiveis : numeros),
    [modo, visiveis, numeros],
  );

  // Na rolagem, descobre o que está à vista para desenhar só isso e as
  // vizinhas. O observador só avisa das páginas que entraram ou saíram
  // agora, então o conjunto das que estão à vista é mantido entre um aviso
  // e outro — sem isso, uma página visível que "não mudou" era solta e
  // redesenhada.
  useEffect(() => {
    if (total === 0 || modo !== "rolagem") return;

    const palco = palcoRef.current;
    if (!palco) return;

    const vistas = new Set<number>();
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          const numero = Number(
            (e.target as HTMLElement).dataset.pagina ?? "0",
          );
          if (e.isIntersecting) vistas.add(numero);
          else vistas.delete(numero);
        }

        if (vistas.size === 0) return;

        const comVizinhas = new Set<number>();
        for (const n of vistas) {
          for (let d = -VIZINHAS; d <= VIZINHAS; d++) {
            const alvo = n + d;
            if (alvo >= 1 && alvo <= total) comVizinhas.add(alvo);
          }
        }

        // Mesma lista, mesmo array: um array novo com o mesmo conteúdo
        // mandaria redesenhar todas as páginas à vista.
        const novas = [...comVizinhas].sort((a, b) => a - b);
        setVisiveis((atuais) =>
          atuais.length === novas.length && atuais.every((n, i) => n === novas[i])
            ? atuais
            : novas,
        );
      },
      { root: palco },
    );

    for (const caixa of caixasRef.current.values()) observador.observe(caixa);
    return () => observador.disconnect();
  }, [modo, total]);

  // A página atual, na rolagem, é a que está sob a linha de leitura — a
  // 30% da altura da tela. Uma linha só não tem empate: antes, "a mais
  // visível" era decidida entre as páginas que acabavam de mudar, e na
  // fronteira entre duas o número ficava trocando.
  useEffect(() => {
    if (total === 0 || modo !== "rolagem") return;
    const palco = palcoRef.current;
    if (!palco) return;

    let quadro = 0;
    const atualizar = () => {
      quadro = 0;
      const noFim =
        palco.scrollTop + palco.clientHeight >= palco.scrollHeight - 2;
      let atual = noFim ? total : 1;
      if (!noFim) {
        const linha = palco.scrollTop + palco.clientHeight * 0.3;
        for (const [numero, caixa] of caixasRef.current) {
          if (caixa.offsetTop <= linha && numero > atual) atual = numero;
        }
      }
      setPagina((antes) => (antes === atual ? antes : atual));
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar);
    };

    palco.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      palco.removeEventListener("scroll", aoRolar);
      cancelAnimationFrame(quadro);
    };
  }, [modo, total]);

  /* ---------------- desenho das páginas ---------------- */

  const termoRef = useRef(termoAtivo);
  useEffect(() => {
    termoRef.current = termoAtivo;
    // Termo novo: repinta as páginas já desenhadas.
    for (const caixa of caixasRef.current.values()) {
      const camada = caixa.querySelector<HTMLElement>(".textLayer");
      if (camada?.childElementCount) destacarBusca(camada, termoAtivo);
    }
  }, [termoAtivo]);

  /// O que já foi desenhado, com a escala e o OCR de então e o canvas onde
  /// foi parar: página igual não se desenha de novo a cada rolada. Antes, cada
  /// mudança nas páginas à vista redesenhava todas elas, uma por uma.
  const prontasRef = useRef(
    new Map<number, { chave: string; canvas: HTMLCanvasElement }>(),
  );
  /// Páginas sendo desenhadas agora, com a hora em que começaram.
  const emAndamentoRef = useRef(new Map<number, number>());
  /// Sobe para mandar desenhar de novo o que está à vista e em branco.
  const [redesenho, setRedesenho] = useState(0);
  const [falhou, setFalhou] = useState(false);
  const paginaRef = useRef(pagina);
  const ativasRef = useRef(ativas);
  useEffect(() => {
    paginaRef.current = pagina;
    ativasRef.current = ativas;
  }, [pagina, ativas]);

  useEffect(() => {
    const pdfjs = pdfjsRef.current;
    const documento = docRef.current;
    if (!pdfjs || !documento || escala === 0 || ativas.length === 0) return;

    let cancelado = false;
    const desenhadas = desenhadasRef.current;
    const prontas = prontasRef.current;
    const emAndamento = emAndamentoRef.current;

    // Solta o que saiu de vista: PDF grande estoura a memória se guardar tudo.
    for (const [numero, render] of desenhadas) {
      if (!ativas.includes(numero)) {
        render.cancelar();
        desenhadas.delete(numero);
        prontas.delete(numero);
        const caixa = caixasRef.current.get(numero);
        caixa?.querySelector(".textLayer")?.replaceChildren();
      }
    }

    const chaveDe = (numero: number) =>
      `${escala}|${ocrPaginas.get(numero)?.linhas.length ?? 0}`;
    const jaPronta = (numero: number, canvas: Element | null | undefined) => {
      const p = prontas.get(numero);
      return p !== undefined && p.chave === chaveDe(numero) && p.canvas === canvas;
    };

    // A página da tela primeiro; depois as vizinhas, das mais perto às mais
    // longe. Antes ia em ordem crescente, e a de cima da tela vinha antes.
    const atual = paginaRef.current;
    const fila = [...ativas].sort(
      (a, b) => Math.abs(a - atual) - Math.abs(b - atual) || a - b,
    );

    (async () => {
      for (const numero of fila) {
        if (cancelado) return;
        const caixa = caixasRef.current.get(numero);
        if (!caixa) continue;

        const canvas = caixa.querySelector("canvas.pdf-canvas");
        const texto = caixa.querySelector<HTMLDivElement>(".textLayer");
        if (!(canvas instanceof HTMLCanvasElement) || !texto) continue;
        if (jaPronta(numero, canvas)) continue;

        desenhadas.get(numero)?.cancelar();
        emAndamento.set(numero, Date.now());
        try {
          const render = await renderizarPagina({
            pdfjs,
            doc: documento,
            numero,
            caixa,
            canvas,
            texto,
            escala,
            ocr: ocrPaginas.get(numero)?.linhas,
          });
          if (cancelado) {
            render.cancelar();
            return;
          }
          desenhadas.set(numero, render);
          prontas.set(numero, { chave: chaveDe(numero), canvas });
          setFalhou(false);
          if (termoRef.current) destacarBusca(texto, termoRef.current);
        } catch {
          // Sem memória para o canvas, quase sempre. O vigia abaixo tenta de
          // novo; o aviso só aparece se a página da tela continuar em branco.
          if (!cancelado && numero === paginaRef.current) setFalhou(true);
        } finally {
          emAndamento.delete(numero);
        }
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [ativas, escala, ocrPaginas, redesenho]);

  // O vigia: a página à vista que continua em branco — o desenho travou com a
  // janela escondida, ou faltou memória — é desenhada de novo. Confere ao
  // voltar para a janela e a cada poucos segundos.
  useEffect(() => {
    const conferir = () => {
      if (document.visibilityState !== "visible") return;
      const palco = palcoRef.current;
      if (!palco) return;
      const tela = palco.getBoundingClientRect();
      const agora = Date.now();
      for (const numero of ativasRef.current) {
        const caixa = caixasRef.current.get(numero);
        if (!caixa) continue;
        const r = caixa.getBoundingClientRect();
        if (r.bottom <= tela.top || r.top >= tela.bottom) continue;
        const canvas = caixa.querySelector("canvas.pdf-canvas");
        if (prontasRef.current.get(numero)?.canvas === canvas) continue;
        const desde = emAndamentoRef.current.get(numero);
        // Desenho em andamento há pouco: deixa terminar.
        if (desde !== undefined && agora - desde < 8000) continue;
        setRedesenho((n) => n + 1);
        return;
      }
    };
    const intervalo = window.setInterval(conferir, 3000);
    document.addEventListener("visibilitychange", conferir);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", conferir);
    };
  }, []);

  /* ---------------- progresso e tempo ---------------- */

  useEffect(() => {
    if (total === 0) return;
    salvarProgresso(id, { location: String(pagina), percent: pagina / total });
  }, [pagina, total, id]);

  const segundosPorPagina = useTempo(
    id,
    total ? { secao: "pdf", indice: pagina } : null,
  );

  /// Capítulo atual e onde ele acaba, pelo sumário.
  const { capitulo, fimCapitulo } = useMemo(() => {
    let atual: ItemSumario | null = null;
    let fim = total + 1;
    for (const item of sumario) {
      if (item.pagina <= pagina && (!atual || item.pagina >= atual.pagina)) {
        atual = item;
      }
      if (item.pagina > pagina && item.pagina < fim) fim = item.pagina;
    }
    return { capitulo: atual?.label ?? null, fimCapitulo: fim };
  }, [sumario, pagina, total]);

  const restante = tempoRestante(
    Math.max(fimCapitulo - pagina, 1),
    segundosPorPagina,
  );

  /* ---------------- navegação ---------------- */

  /// `salto`: veio do sumário, da busca, das miniaturas ou da barra — guarda
  /// de onde saiu para o "voltar" do rodapé.
  const irPara = useCallback(
    (numero: number, salto = false) => {
      const alvo = Math.min(Math.max(numero, 1), total || 1);
      if (salto && Math.abs(alvo - pagina) > 1) setRetorno(pagina);
      setPagina(alvo);
      setBolha(null);

      if (modo === "rolagem") {
        // Topo da página logo abaixo da barra, como ao abrir o livro — a
        // linha de leitura cai nela e o número não muda sozinho depois.
        const caixa = caixasRef.current.get(alvo);
        const palco = palcoRef.current;
        if (caixa && palco) {
          palco.scrollTop =
            caixa.offsetTop - parseFloat(getComputedStyle(palco).paddingTop);
        }
      } else {
        palcoRef.current?.scrollTo({ top: 0 });
      }
    },
    [total, modo, pagina],
  );

  /* ---------------- desenho à mão ---------------- */

  const gravarDesenho = useCallback(
    (numero: number, dados: DesenhoPagina) => {
      window.clearTimeout(gravacoes.current.get(numero));
      gravacoes.current.set(
        numero,
        window.setTimeout(() => {
          fetch(`/api/livros/${id}/desenhos/${numero}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(dados),
            keepalive: true,
          }).catch(() => {});
        }, 600),
      );
    },
    [id],
  );

  const mudarDesenho = useCallback(
    (numero: number, novo: DesenhoPagina, registrar = true) => {
      setDesenhos((atuais) => {
        if (registrar) {
          const anterior = atuais.get(numero) ?? VAZIO;
          setHistorico((h) => [...h.slice(-99), { pagina: numero, anterior }]);
        }
        return new Map(atuais).set(numero, novo);
      });
      gravarDesenho(numero, novo);
    },
    [gravarDesenho],
  );

  const desfazer = useCallback(() => {
    const ultimo = historico[historico.length - 1];
    if (!ultimo) return;
    setHistorico((h) => h.slice(0, -1));
    setDesenhos((atuais) => new Map(atuais).set(ultimo.pagina, ultimo.anterior));
    gravarDesenho(ultimo.pagina, ultimo.anterior);
  }, [historico, gravarDesenho]);

  /* ---------------- teclado e roda ---------------- */

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      // Ctrl + e Ctrl − dão zoom no PDF, não na página inteira. O zoom do
      // navegador encolhia a tela, o leitor reajustava a página à largura e
      // redesenhava tudo: piscava e voltava ao mesmo tamanho.
      if (evento.ctrlKey || evento.metaKey) {
        if (evento.key === "=" || evento.key === "+") {
          evento.preventDefault();
          mudarZoom((z) => proximoDegrau(z, 1));
        } else if (evento.key === "-" || evento.key === "_") {
          evento.preventDefault();
          mudarZoom((z) => proximoDegrau(z, -1));
        } else if (evento.key === "0") {
          evento.preventDefault();
          mudarZoom(() => 1);
        } else if (evento.key.toLowerCase() === "z" && desenhando) {
          evento.preventDefault();
          desfazer();
        }
        return;
      }

      const alvo = evento.target as HTMLElement | null;
      if (alvo?.tagName === "INPUT" || alvo?.tagName === "TEXTAREA") return;
      if (evento.key === "Escape") {
        setBolha(null);
        setMenu(false);
        if (desenhando) setDesenhando(false);
      }
      if (evento.key === "ArrowLeft") irPara(pagina - passo);
      if (evento.key === "ArrowRight") irPara(pagina + passo);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [irPara, pagina, passo, mudarZoom, desenhando, desfazer]);

  // Ctrl + roda do mouse (e o gesto de pinça do trackpad, que chega igual)
  // também é zoom do PDF. Os eventos vêm em rajada; o zoom é aplicado quando
  // a rajada acalma, para não redesenhar as páginas a cada tique.
  useEffect(() => {
    let alvo: number | null = null;
    let espera = 0;

    function aoRolar(evento: WheelEvent) {
      if (!evento.ctrlKey && !evento.metaKey) return;
      evento.preventDefault();
      alvo = (alvo ?? zoomRef.current) * Math.exp(-evento.deltaY * 0.0025);
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        const final = alvo ?? zoomRef.current;
        alvo = null;
        mudarZoom(() => final);
      }, 70);
    }

    window.addEventListener("wheel", aoRolar, { passive: false });
    return () => {
      window.removeEventListener("wheel", aoRolar);
      window.clearTimeout(espera);
    };
  }, [mudarZoom]);

  /* ---------------- aparência ---------------- */

  function mudarTema(novo: Tema) {
    setTema(novo);
    gravarPreferencias({ tema: novo });
  }

  function mudarModo(novo: ModoPdf) {
    setModo(novo);
    posicionarRef.current = true;
    // Os modos medem o zoom de jeitos diferentes (largura contra página
    // inteira), então trocar de modo recomeça do tamanho que cabe.
    zoomRef.current = 1;
    setZoom(1);
    gravarZoom(id, 1);
    gravarPreferencias({ modoPdf: novo });
  }

  /* ---------------- mão para arrastar ---------------- */

  const arrasto = useRef<{ x: number; y: number; esq: number; topo: number } | null>(
    null,
  );

  /* ---------------- grifos ---------------- */

  const grifosPorPagina = useMemo(() => {
    const mapa = new Map<number, Grifo[]>();
    for (const g of grifos) {
      const n = Number(g.location);
      mapa.set(n, [...(mapa.get(n) ?? []), g]);
    }
    return mapa;
  }, [grifos]);

  /// Os grifos na ordem do livro: página, depois de cima para baixo.
  const grifosOrdenados = useMemo(
    () =>
      [...grifos].sort(
        (a, b) =>
          Number(a.location) - Number(b.location) ||
          (retangulos(a)[0]?.[1] ?? 0) - (retangulos(b)[0]?.[1] ?? 0),
      ),
    [grifos],
  );

  function aoSoltarMouse(evento: React.MouseEvent) {
    if (desenhando || mao) return;
    const selecao = window.getSelection();

    if (selecao && !selecao.isCollapsed && selecao.rangeCount) {
      const range = selecao.getRangeAt(0);
      const caixa = (
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement
      )?.closest<HTMLElement>(".pdf-pagina");
      if (!caixa || !palcoRef.current?.contains(caixa)) return;

      const texto = selecao.toString().replace(/\s+/g, " ").trim();
      const rects = retangulosDaSelecao(range, caixa);
      if (!texto || rects.length === 0) return;

      setBolha({
        tipo: "selecao",
        ancora: range.getBoundingClientRect(),
        pagina: Number(caixa.dataset.pagina),
        texto,
        rects,
      });
      return;
    }

    // Clique simples: tem grifo embaixo do ponteiro?
    const caixa = (evento.target as HTMLElement).closest<HTMLElement>(
      ".pdf-pagina",
    );
    if (!caixa) {
      setBolha(null);
      return;
    }
    const p = caixa.getBoundingClientRect();
    const x = (evento.clientX - p.left) / p.width;
    const y = (evento.clientY - p.top) / p.height;
    const achado = (grifosPorPagina.get(Number(caixa.dataset.pagina)) ?? []).find(
      (g) =>
        retangulos(g).some(
          ([rx, ry, rl, ra]) => x >= rx && x <= rx + rl && y >= ry && y <= ry + ra,
        ),
    );
    setBolha(
      achado ? { tipo: "grifo", grifo: achado, ancora: ancoraDoGrifo(achado, p) } : null,
    );
  }

  async function grifar(cor: Cor) {
    if (!bolha) return;
    if (bolha.tipo === "grifo") {
      const g = bolha.grifo;
      setGrifos((atuais) => atuais.map((x) => (x.id === g.id ? { ...x, color: cor } : x)));
      setBolha(null);
      await atualizarGrifo(g.id, { color: cor });
      return;
    }
    const { pagina: numero, texto, rects } = bolha;
    setBolha(null);
    window.getSelection()?.removeAllRanges();
    const novo = await criarGrifo(id, {
      location: String(numero),
      texto,
      color: cor,
      rects,
    });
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
    const { pagina: numero, texto, rects } = bolha;
    setBolha(null);
    window.getSelection()?.removeAllRanges();
    setNota({ grifo: notaNova(String(numero), texto, rects), ancora });
  }

  async function salvarNota(g: Grifo, texto: string) {
    if (!g.id) {
      if (!texto) return;
      const novo = await criarGrifo(id, {
        location: g.location,
        texto: g.texto,
        color: "nota",
        note: texto,
        rects: retangulos(g),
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

  /* ---------------- marcadores e busca ---------------- */

  const marcadorAqui = marcadores.find((m) => m.location === String(pagina));

  async function alternarMarcador() {
    if (marcadorAqui) {
      setMarcadores((atuais) => atuais.filter((m) => m.id !== marcadorAqui.id));
      await fetch(`/api/marcadores/${marcadorAqui.id}`, { method: "DELETE" });
      return;
    }
    const resposta = await fetch(`/api/livros/${id}/marcadores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: String(pagina),
        label: capitulo ? `Pág. ${pagina} · ${capitulo}` : `Página ${pagina}`,
      }),
    });
    if (resposta.ok) {
      const novo = await resposta.json();
      setMarcadores((atuais) => [...atuais, novo]);
    }
  }

  async function buscar(evento: React.FormEvent) {
    evento.preventDefault();
    await buscarTermo(termo);
  }

  /// Busca no PDF inteiro — pela caixa de busca, ou pelo "ver no livro" do
  /// X-Ray.
  async function buscarTermo(alvo: string) {
    const documento = docRef.current;
    const limpo = alvo.trim();
    if (!documento || limpo.length < 2) return;

    setBuscando(true);
    setResultados([]);
    setTermoAtivo(limpo);
    const achados: Resultado[] = [];

    try {
      for (let n = 1; n <= documento.numPages; n++) {
        const lido = ocrPaginasRef.current.get(n);
        const texto = lido
          ? lido.texto
          : (await documento.getPage(n).then((p) => p.getTextContent())).items
              .map((i) => ("str" in i ? i.str : ""))
              .join(" ");

        const trecho = trechoAchado(texto, limpo);
        if (trecho) achados.push({ pagina: n, trecho });
        if (achados.length > 150) break;
      }
      setResultados(achados);
    } finally {
      setBuscando(false);
    }
  }

  /* ---------------- parceiro ---------------- */

  const obterContexto = useCallback(async () => {
    const documento = docRef.current;
    const onde = `pág. ${pagina} de ${total}${capitulo ? ` · ${capitulo}` : ""}`;
    if (!documento) return { onde, textoDaPagina: null };
    let texto = await textoDe(documento, pagina);
    // Página quase vazia (abertura de capítulo, figura): leva a seguinte junto.
    if (texto.length < 700 && pagina < total) {
      texto += `\n\n[pág. ${pagina + 1}]\n${await textoDe(documento, pagina + 1)}`;
    }
    return { onde, textoDaPagina: texto };
  }, [pagina, total, capitulo, textoDe]);

  /// A página atual como imagem, para o parceiro ler livro escaneado. Até
  /// 1600px de largura: nítido para ler letra miúda, leve para mandar.
  const obterFoto = useCallback(async (): Promise<Foto | null> => {
    const documento = docRef.current;
    if (!documento) return null;
    const pag = await documento.getPage(pagina);
    const base = pag.getViewport({ scale: 1 });
    const vp = pag.getViewport({ scale: Math.min(1600 / base.width, 3) });
    const tela = document.createElement("canvas");
    tela.width = Math.round(vp.width);
    tela.height = Math.round(vp.height);
    await pag.render({ canvas: tela, viewport: vp }).promise;
    const url = tela.toDataURL("image/jpeg", 0.85);
    return { dados: url.slice(url.indexOf(",") + 1), tipo: "image/jpeg" };
  }, [pagina]);

  /// Página sem texto que dê para extrair — livro escaneado. Com o parceiro
  /// aberto, cada página nova é conferida; a foto vai sozinha nessas.
  const [paginaSemTexto, setPaginaSemTexto] = useState(false);
  useEffect(() => {
    if (!doc || gavetaDireita !== "parceiro") return;
    let vivo = true;
    textoDe(doc, pagina).then((t) => {
      if (vivo) setPaginaSemTexto(t.replace(/\s/g, "").length < 80);
    });
    return () => {
      vivo = false;
    };
  }, [doc, pagina, gavetaDireita, textoDe, ocrPaginas]);

  function perguntarSobre(trecho: string) {
    setTrechoParceiro(trecho);
    setGavetaDireita("parceiro");
    setBolha(null);
    setDicionario(null);
  }

  /* ---------------- barras ---------------- */

  const fixas =
    menu ||
    desenhando ||
    carregando ||
    gavetaEsquerda !== null ||
    gavetaDireita !== null;
  const barras = useBarras(foco, fixas);
  const ebook = useEbook(id);

  // No celular não há mouse chegando na borda: um toque na página mostra e
  // esconde as barras (menos em grifo, link ou botão, que têm o seu toque).
  const alternarBarras = barras.alternar;
  useEffect(() => {
    const palco = palcoRef.current;
    if (!palco || !window.matchMedia("(pointer: coarse)").matches) return;
    function aoTocar(e: MouseEvent) {
      if (window.getSelection()?.toString()) return;
      if ((e.target as HTMLElement | null)?.closest("button, a, input, textarea, [role=dialog]")) return;
      alternarBarras();
    }
    palco.addEventListener("click", aoTocar);
    return () => palco.removeEventListener("click", aoTocar);
  }, [alternarBarras]);

  const botoes: BotaoBarra[] = [
    {
      id: "sumario",
      rotulo: "Sumário e páginas",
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
      rotulo: marcadorAqui ? "Tirar o marcador desta página" : "Marcar esta página",
      icone: (
        <Bookmark
          className="size-[18px]"
          fill={marcadorAqui ? "currentColor" : "none"}
        />
      ),
      tipo: "alternar",
      ativo: Boolean(marcadorAqui),
      aoClicar: alternarMarcador,
    },
    {
      id: "desenhar",
      rotulo: "Desenhar e escrever na página",
      icone: <Highlighter className="size-[18px]" />,
      tipo: "alternar",
      ativo: desenhando,
      // Desenhando, o botão de sair fica à mostra.
      principal: desenhando,
      aoClicar: () => {
        setDesenhando((d) => !d);
        setBolha(null);
        setMenu(false);
      },
    },
    {
      id: "caderno",
      rotulo: "Caderno: grifos e notas",
      icone: <NotebookPen className="size-[18px]" />,
      ativo: gavetaDireita === "caderno",
      aoClicar: () =>
        setGavetaDireita((g) => (g === "caderno" ? null : "caderno")),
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
      aoClicar: () =>
        setGavetaDireita((g) => (g === "parceiro" ? null : "parceiro")),
    },
    {
      id: "ebook",
      rotulo: "Ler como e-book: letra, tamanho e fundo do seu jeito",
      icone: <BookOpenText className="size-[18px]" />,
      aoClicar: ebook.abrir,
    },
    {
      id: "aparencia",
      rotulo: "Aparência: fundo e zoom",
      icone: <Type className="size-[18px]" />,
      ativo: menu,
      aoClicar: () => setMenu((m) => !m),
    },
  ];

  /* ---------------- miniaturas ---------------- */

  const marcasPorPagina = useMemo(() => {
    const mapa = new Map<number, { grifo: boolean; nota: boolean; desenho: boolean }>();
    const pegar = (n: number) => {
      const atual = mapa.get(n) ?? { grifo: false, nota: false, desenho: false };
      mapa.set(n, atual);
      return atual;
    };
    for (const g of grifos) {
      const m = pegar(Number(g.location));
      m.grifo = true;
      if (g.note) m.nota = true;
    }
    for (const [n, d] of desenhos) {
      if (d.tracos.length || d.textos.length) pegar(n).desenho = true;
    }
    return mapa;
  }, [grifos, desenhos]);

  /* ---------------- render ---------------- */

  // Tamanho reservado para cada página antes de ela ser (re)desenhada: a
  // barra de rolagem não pula conforme as páginas entram, e no zoom a página
  // muda de tamanho na hora — o desenho antigo estica até o novo chegar.
  const alturaReservada = escala === 0 ? 0 : proporcao.altura * escala;
  const larguraReservada = escala === 0 ? 0 : proporcao.largura * escala;

  const rotuloPagina =
    modo === "duas" && pagina < total
      ? `${pagina}–${pagina + 1} de ${total || "—"}`
      : `${pagina} de ${total || "—"}`;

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
              rotulo: "Zoom",
              valor: `${Math.round(zoom * 100)}%`,
              diminuir: () => mudarZoom((z) => proximoDegrau(z, -1)),
              aumentar: () => mudarZoom((z) => proximoDegrau(z, 1)),
              dica: "Ctrl + / Ctrl −",
            }}
            modos={{
              atual: modo,
              opcoes: [
                { valor: "rolagem", rotulo: "Rolando" },
                { valor: "pagina", rotulo: "Página" },
                { valor: "duas", rotulo: "2 páginas" },
              ],
              aoMudar: (v) => mudarModo(v as ModoPdf),
            }}
            foco={foco}
            aoFoco={(v) => {
              setFoco(v);
              gravarPreferencias({ foco: v });
            }}
            mao={{
              ativa: mao,
              aoMudar: (v) => {
                setMao(v);
                gravarPreferencias({ mao: v });
              },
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
            <div data-rolagem className="h-full">
              {gavetaEsquerda === "busca" ? (
                <>
                  <form onSubmit={buscar} className="mb-3 flex gap-1.5">
                    <input
                      autoFocus
                      value={termo}
                      onChange={(e) => setTermo(e.target.value)}
                      placeholder="Palavra ou frase"
                      aria-label="Buscar no PDF"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-(--l-fio) bg-transparent px-3 text-[13px] outline-none focus:border-(--acento)"
                    />
                    {termoAtivo && (
                      <button
                        type="button"
                        onClick={() => {
                          setTermo("");
                          setTermoAtivo(null);
                          setResultados(null);
                        }}
                        className="rounded-lg px-2 text-[12px] text-(--l-tinta-2) hover:bg-(--l-realce)"
                      >
                        Limpar
                      </button>
                    )}
                  </form>
                  {buscando && (
                    <p className="text-[12.5px] text-(--l-tinta-2)">Procurando…</p>
                  )}
                  {!buscando && resultados && (
                    <p className="mb-2 text-[12px] text-(--l-tinta-2)">
                      {resultados.length === 0
                        ? "Nada encontrado."
                        : `${resultados.length} ${resultados.length === 1 ? "página" : "páginas"} — tudo pintado de laranja no texto`}
                    </p>
                  )}
                  <ul className="space-y-0.5">
                    {resultados?.map((r) => (
                      <ItemGaveta
                        key={r.pagina}
                        ativo={r.pagina === pagina}
                        aoClicar={() => irPara(r.pagina, true)}
                      >
                        <span className="block text-[11px] font-semibold text-(--l-tinta-2)">
                          pág. {r.pagina}
                        </span>
                        <TrechoAchado trecho={r.trecho} termo={termoAtivo ?? ""} />
                      </ItemGaveta>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <Abas
                    abas={[
                      { valor: "sumario", rotulo: "Sumário" },
                      { valor: "paginas", rotulo: "Páginas" },
                      { valor: "marcadores", rotulo: "Marcadores" },
                      { valor: "palavras", rotulo: "Palavras" },
                      { valor: "xray", rotulo: "X-Ray" },
                    ]}
                    atual={gavetaEsquerda}
                    aoMudar={(v) => setGavetaEsquerda(v)}
                  />
                  {gavetaEsquerda === "sumario" &&
                    (sumario.length === 0 ? (
                      <p className="text-[13px] text-(--l-tinta-2)">
                        Este PDF não traz sumário. As miniaturas, na aba ao
                        lado, ajudam a achar o caminho.
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {sumario.map((item, i) => (
                          <ItemGaveta
                            key={`${item.label}-${i}`}
                            recuo={item.nivel}
                            ativo={item.label === capitulo}
                            aoClicar={() => irPara(item.pagina, true)}
                            depois={
                              <span className="pt-1.5 text-[11px] text-(--l-tinta-2) tabular-nums">
                                {item.pagina}
                              </span>
                            }
                          >
                            {item.label}
                          </ItemGaveta>
                        ))}
                      </ul>
                    ))}
                  {gavetaEsquerda === "paginas" && doc && (
                    <Miniaturas
                      doc={doc}
                      total={total}
                      atual={pagina}
                      marcas={marcasPorPagina}
                      irPara={(n) => irPara(n, true)}
                    />
                  )}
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
                    <Vocabulario livroId={id} irPara={(p) => irPara(Number(p), true)} />
                  )}
                  {gavetaEsquerda === "marcadores" &&
                    (marcadores.length === 0 ? (
                      <p className="text-[13px] text-(--l-tinta-2)">
                        Nenhum marcador. O ícone de marcador, lá em cima, guarda
                        a página em que você está.
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {[...marcadores]
                          .sort((a, b) => Number(a.location) - Number(b.location))
                          .map((m) => (
                            <ItemGaveta
                              key={m.id}
                              ativo={m.location === String(pagina)}
                              aoClicar={() => irPara(Number(m.location), true)}
                              depois={
                                <button
                                  type="button"
                                  aria-label="Tirar marcador"
                                  title="Tirar marcador"
                                  onClick={async () => {
                                    setMarcadores((a) => a.filter((x) => x.id !== m.id));
                                    await fetch(`/api/marcadores/${m.id}`, {
                                      method: "DELETE",
                                    });
                                  }}
                                  className="leitor-icone size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                                >
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                </button>
                              }
                            >
                              {m.label ?? `Página ${m.location}`}
                            </ItemGaveta>
                          ))}
                      </ul>
                    ))}
                </>
              )}
            </div>
          </Gaveta>
        )}

        {/* A coluna da página: o rodapé e a bandeja do desenho se
            centralizam nela, não na janela — com uma gaveta aberta, ficam
            em cima do livro, e não da gaveta. */}
        <div className="relative flex min-w-0 flex-1 flex-col">
        {desenhando && (
          <BandejaDesenho
            ferramenta={ferramenta}
            aoFerramenta={setFerramenta}
            podeDesfazer={historico.length > 0}
            desfazer={desfazer}
            limparPagina={() => {
              const atual = desenhos.get(pagina);
              if (atual && (atual.tracos.length || atual.textos.length)) {
                mudarDesenho(pagina, VAZIO);
              }
            }}
            pronto={() => setDesenhando(false)}
          />
        )}
        <div
          ref={palcoRef}
          className={`leitor-palco leitor-palco-pdf palco-${modo} ${
            mao && !desenhando ? "palco-mao" : ""
          }`}
          onMouseUp={aoSoltarMouse}
          onScroll={() => bolha && setBolha(null)}
          onPointerDown={(e) => {
            if (!mao || desenhando || e.button !== 0) return;
            const palco = e.currentTarget;
            arrasto.current = {
              x: e.clientX,
              y: e.clientY,
              esq: palco.scrollLeft,
              topo: palco.scrollTop,
            };
            palco.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const a = arrasto.current;
            if (!a) return;
            e.currentTarget.scrollLeft = a.esq - (e.clientX - a.x);
            e.currentTarget.scrollTop = a.topo - (e.clientY - a.y);
          }}
          onPointerUp={() => {
            arrasto.current = null;
          }}
        >
          {carregando && <p className="leitor-aviso">Abrindo livro…</p>}
          {erro && (
            <p className="leitor-aviso text-perigo" role="alert">
              {erro}
            </p>
          )}

          {numeros.map((numero) => {
            const visivel = ativas.includes(numero);
            return (
              <div
                key={numero}
                data-pagina={numero}
                className="pdf-pagina"
                style={{
                  width: larguraReservada || undefined,
                  height: alturaReservada || undefined,
                }}
                ref={(el) => {
                  if (el) caixasRef.current.set(numero, el);
                  else caixasRef.current.delete(numero);
                }}
              >
                <canvas className="pdf-canvas" />
                {visivel && (
                  <CamadaGrifos grifos={grifosPorPagina.get(numero) ?? []} />
                )}
                <div className="textLayer" />
                {visivel && (
                  <CamadaDesenho
                    desenho={desenhos.get(numero) ?? VAZIO}
                    ferramenta={desenhando ? ferramenta : null}
                    largura={larguraReservada}
                    altura={alturaReservada}
                    aoMudar={(novo, registrar) =>
                      mudarDesenho(numero, novo, registrar)
                    }
                  />
                )}
                {visivel && (
                  <MarcasDeNota
                    grifos={grifosPorPagina.get(numero) ?? []}
                    aoAbrir={(g, ancora) => setNota({ grifo: g, ancora })}
                  />
                )}
              </div>
            );
          })}
        </div>
        {falhou && (
          <div
            role="alert"
            className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#1f2430] py-1.5 pr-1.5 pl-4 text-[13px] text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.5)]"
          >
            <span>A página não desenhou — pode ser falta de memória.</span>
            <button
              type="button"
              onClick={() => {
                setFalhou(false);
                prontasRef.current.clear();
                setRedesenho((n) => n + 1);
              }}
              className="rounded-full bg-white/15 px-3 py-1 font-semibold hover:bg-white/25"
            >
              Tentar de novo
            </button>
          </div>
        )}
        <AvisoEbook aviso={ebook.aviso} aoFechar={ebook.fechar} />
        {ocr && !avisoOcrDispensado && (
          <AvisoOcr
            estado={ocr}
            aoIniciar={reconhecerTexto}
            aoDispensar={() => setAvisoOcrDispensado(true)}
          />
        )}
        <Rodape
          visivel={barras.visiveis}
          segurar={barras.segurar}
          rotulo={rotuloPagina}
          detalhe={
            restante
              ? `${restante} ${fimCapitulo <= total ? "no capítulo" : "no livro"}`
              : null
          }
          anterior={() => irPara(pagina - passo)}
          proxima={() => irPara(pagina + passo)}
          podeAnterior={pagina > 1}
          podeProxima={total > 0 && pagina + passo - 1 < total}
          folhear={
            total > 1
              ? {
                  min: 1,
                  max: total,
                  valor: pagina,
                  previa: (v) => {
                    let nome: string | null = null;
                    for (const item of sumario) {
                      if (item.pagina <= v) nome = item.label;
                    }
                    return nome ? `pág. ${v} · ${nome}` : `pág. ${v}`;
                  },
                  aoSoltar: (v) => irPara(v, true),
                }
              : null
          }
          retorno={
            retorno !== null && retorno !== pagina
              ? {
                  rotulo: `voltar pra pág. ${retorno}`,
                  voltar: () => {
                    irPara(retorno);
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
                rotulo={(g) => `pág. ${g.location}`}
                irPara={(g) => irPara(Number(g.location), true)}
                aoNota={salvarNota}
                aoApagar={removerGrifo}
                aoExportar={() =>
                  exportarCaderno(titulo, autor, grifosOrdenados, (g) => `Pág. ${g.location}`)
                }
              />
            ) : (
              <Parceiro
                endereco={`/api/livros/${id}/parceiro`}
                obterContexto={obterContexto}
                trecho={trechoParceiro}
                aoLimparTrecho={() => setTrechoParceiro(null)}
                obterFoto={obterFoto}
                paginaSemTexto={paginaSemTexto}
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
                  // Guarda no Vocabulário, com a frase e a página.
                  if (bolha.tipo === "selecao") {
                    const selecao = window.getSelection();
                    const frase = selecao?.rangeCount ? fraseDaSelecao(selecao.getRangeAt(0)) : null;
                    guardarPalavra(id, {
                      palavra: palavraUnica,
                      frase,
                      location: String(bolha.pagina),
                    });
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
          aoApagar={
            bolha.tipo === "grifo" ? () => removerGrifo(bolha.grifo) : undefined
          }
        />
      )}

      {nota && (
        <EditorNota
          key={nota.grifo.id}
          ancora={nota.ancora}
          trecho={nota.grifo.texto}
          inicial={
            grifos.find((g) => g.id === nota.grifo.id)?.note ?? nota.grifo.note ?? ""
          }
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
            perguntarSobre(
              `O que "${dicionario.palavra}" quer dizer neste trecho?`,
            )
          }
          aoAchar={(definicao) => guardarPalavra(id, { palavra: dicionario.palavra, definicao })}
        />
      )}
    </div>
  );
}

/// Trecho de resultado da busca, com o termo em negrito.
function TrechoAchado({ trecho, termo }: { trecho: string; termo: string }) {
  const alvo = normalizar(termo);
  const posicao = alvo ? normalizar(trecho).indexOf(alvo) : -1;
  if (posicao === -1) return <span className="text-[12.5px]">…{trecho}…</span>;
  return (
    <span className="text-[12.5px]">
      …{trecho.slice(0, posicao)}
      <strong className="rounded-sm bg-[rgb(255_170_0/0.3)]">
        {trecho.slice(posicao, posicao + alvo.length)}
      </strong>
      {trecho.slice(posicao + alvo.length)}…
    </span>
  );
}

/// Os retângulos da seleção, em frações da página, juntos por linha: o PDF
/// quebra cada linha em muitos pedaços de texto, e um grifo com cem
/// retângulos colados seria só peso.
function retangulosDaSelecao(range: Range, caixa: HTMLElement): Retangulo[] {
  const p = caixa.getBoundingClientRect();
  const brutos = [...range.getClientRects()]
    .filter(
      (r) =>
        r.width > 0.5 &&
        r.height > 0.5 &&
        r.height < p.height * 0.12 &&
        r.right > p.left &&
        r.left < p.right &&
        r.bottom > p.top &&
        r.top < p.bottom,
    )
    .map((r) => {
      const x = Math.max(r.left, p.left);
      const y = Math.max(r.top, p.top);
      return {
        x: (x - p.left) / p.width,
        y: (y - p.top) / p.height,
        d: (Math.min(r.right, p.right) - p.left) / p.width,
        b: (Math.min(r.bottom, p.bottom) - p.top) / p.height,
      };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const linhas: typeof brutos = [];
  for (const r of brutos) {
    const ultima = linhas[linhas.length - 1];
    const sobreposicao = ultima
      ? Math.min(ultima.b, r.b) - Math.max(ultima.y, r.y)
      : 0;
    const alturaMenor = ultima ? Math.min(ultima.b - ultima.y, r.b - r.y) : 0;
    if (ultima && sobreposicao > alturaMenor * 0.5 && r.x - ultima.d < 0.03) {
      ultima.x = Math.min(ultima.x, r.x);
      ultima.y = Math.min(ultima.y, r.y);
      ultima.d = Math.max(ultima.d, r.d);
      ultima.b = Math.max(ultima.b, r.b);
    } else {
      linhas.push({ ...r });
    }
  }

  const arred = (v: number) => Math.round(v * 10000) / 10000;
  return linhas
    .slice(0, 200)
    .map((r) => [arred(r.x), arred(r.y), arred(r.d - r.x), arred(r.b - r.y)]);
}

/// O retângulo do grifo na janela, para a bolha se posicionar em cima dele.
function ancoraDoGrifo(g: Grifo, pagina: DOMRect) {
  const rs = retangulos(g);
  const x = Math.min(...rs.map((r) => r[0]));
  const y = Math.min(...rs.map((r) => r[1]));
  const d = Math.max(...rs.map((r) => r[0] + r[2]));
  const b = Math.max(...rs.map((r) => r[1] + r[3]));
  return new DOMRect(
    pagina.left + x * pagina.width,
    pagina.top + y * pagina.height,
    (d - x) * pagina.width,
    (b - y) * pagina.height,
  );
}

/// O texto de uma página, com as quebras de linha do próprio PDF.
async function textoDaPagina(doc: PDFDocumentProxy, numero: number) {
  try {
    const conteudo = await (await doc.getPage(numero)).getTextContent();
    return conteudo.items
      .map((i) =>
        "str" in i ? i.str + ((i as { hasEOL?: boolean }).hasEOL ? "\n" : "") : "",
      )
      .join("")
      .replace(/[ \t]+/g, " ")
      .trim();
  } catch {
    return "";
  }
}

/// O sumário do PDF aponta para destinos; cada um vira número de página.
async function montarSumario(
  doc: PDFDocumentProxy,
  ativo: () => boolean,
  definir: (itens: ItemSumario[]) => void,
) {
  type Bruto = { title: string; dest: unknown; items?: Bruto[] };
  const raiz = (await doc.getOutline()) as Bruto[] | null;
  if (!raiz || !ativo()) return;

  const achatados: ItemSumario[] = [];

  async function percorrer(itens: Bruto[], nivel: number) {
    for (const item of itens) {
      try {
        const destino =
          typeof item.dest === "string"
            ? await doc.getDestination(item.dest)
            : item.dest;

        if (Array.isArray(destino) && destino[0]) {
          const indice = await doc.getPageIndex(destino[0]);
          achatados.push({
            label: item.title.trim(),
            pagina: indice + 1,
            nivel,
          });
        }
      } catch {
        // Um destino quebrado não invalida o resto do sumário.
      }
      if (item.items?.length) await percorrer(item.items, nivel + 1);
    }
  }

  await percorrer(raiz, 0);
  if (ativo()) definir(achatados);
}
