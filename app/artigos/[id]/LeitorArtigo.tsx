"use client";

import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import Typography from "@tiptap/extension-typography";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowLeft,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  FileText,
  MessagesSquare,
  PenLine,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import BarraFormatacao, { MenuSelecao } from "@/app/estudo/[id]/artigos/[artigoId]/BarraFormatacao";
import { criarComandos } from "@/app/estudo/[id]/artigos/[artigoId]/comandos";
import {
  chaveTitulo,
  Comandos,
  Destaque,
  LinkInterno,
  MarcaTexto,
  SugestaoLinks,
} from "@/app/estudo/[id]/artigos/[artigoId]/extensoes";
import { MenuComandos, MenuLinks, renderizar } from "@/app/estudo/[id]/artigos/[artigoId]/ListaSugestoes";
import Parceiro from "@/app/ler/[id]/comum/Parceiro";
import { IDIOMAS, minutosDeLeitura, type EstadoArtigo, type Origem } from "../tipos";

type Artigo = {
  id: string;
  titulo: string;
  resumo: string | null;
  conteudo: string;
  origem: Origem;
  videoId: string | null;
  autor: string | null;
  duracao: number | null;
  idiomaOriginal: string | null;
  estado: EstadoArtigo;
  erro: string | null;
  progresso: number;
  lido: boolean;
  categoria: { id: string; nome: string } | null;
  temOriginal: boolean;
  criadoEm: string;
};
type ItemTitulo = { id: string; titulo: string };
type Secao = { nivel: number; texto: string; pos: number };
type Estado = "salvo" | "salvando" | "editando" | "erro";

const SEM_TITULO = "Sem título";
const LETRAS = [16, 18, 20, 22];
const CHAVE_LETRA = "eslen_artigo_letra";

/// Um artigo aberto. Lendo, é folha de caderno com letra grande, a barra de
/// progresso em cima e o sumário ao lado. Artigo que veio de vídeo se lê
/// como texto próprio: o vídeo não aparece na página (só no menu, para quem
/// quiser abrir). Editando, é o mesmo editor dos artigos de estudo, salvo
/// sozinho.
export default function LeitorArtigo({
  artigo,
  titulos,
  proximo,
  editarInicial,
}: {
  artigo: Artigo;
  titulos: ItemTitulo[];
  proximo: ItemTitulo | null;
  editarInicial: boolean;
}) {
  const router = useRouter();
  const pronto = artigo.estado === "pronto";
  const [editando, setEditando] = useState(editarInicial && pronto);
  const [titulo, setTitulo] = useState(artigo.titulo === SEM_TITULO ? "" : artigo.titulo);
  const [resumo, setResumo] = useState(artigo.resumo ?? "");
  const [estado, setEstado] = useState<Estado>("salvo");
  const [letra, setLetra] = useState(18);
  const [secoes, setSecoes] = useState<Secao[]>([]);
  const [palavras, setPalavras] = useState(0);
  const [progresso, setProgresso] = useState(0);
  const [lido, setLido] = useState(artigo.lido);
  const [retomado, setRetomado] = useState(false);
  const [conversa, setConversa] = useState(false);
  const [trecho, setTrecho] = useState<string | null>(null);
  const [selecao, setSelecao] = useState<{
    texto: string;
    x: number;
    y: number;
    acima: boolean;
  } | null>(null);

  const folha = useRef<HTMLElement>(null);
  const campoTitulo = useRef<HTMLTextAreaElement>(null);
  const titulosRef = useRef(titulos);
  const acoes = useRef<{ abrirLink: (t: string) => void }>({ abrirLink: () => {} });

  useEffect(() => {
    const salva = Number(window.localStorage.getItem(CHAVE_LETRA));
    // localStorage só existe depois de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (LETRAS.includes(salva)) setLetra(salva);
    // A ficha da aba começa no último artigo aberto.
    fetch(`/api/avulsos/${artigo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aberto: true }),
    }).catch(() => {});
  }, [artigo.id]);

  function mudarLetra(passo: -1 | 1) {
    const i = Math.min(LETRAS.length - 1, Math.max(0, LETRAS.indexOf(letra) + passo));
    setLetra(LETRAS[i]);
    window.localStorage.setItem(CHAVE_LETRA, String(LETRAS[i]));
  }

  /* ---------------- o editor ---------------- */

  const extensoes = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        dropcursor: { color: "#2d5bd1", width: 2 },
      }),
      MarcaTexto,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Typography,
      CharacterCount,
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading"
            ? `Título ${node.attrs.level}`
            : "Escreva, ou digite / para ver os comandos…",
      }),
      Destaque,
      // Estas funções leem as refs só quando a pessoa digita ou clica, nunca
      // durante a renderização.
      /* eslint-disable react-hooks/refs */
      LinkInterno.configure({
        existe: (t) => titulosRef.current.some((a) => chaveTitulo(a.titulo) === chaveTitulo(t)),
      }),
      Comandos.configure({
        // Aqui não há livro, então nada de "citar grifo".
        itens: (() => {
          const todos = criarComandos({ abrirGrifos: () => {} });
          return (q: string) => todos(q).filter((c) => !/grifo/i.test(c.titulo));
        })(),
        render: renderizar(MenuComandos),
      }),
      SugestaoLinks.configure({
        titulos: () =>
          titulosRef.current.filter((a) => a.id !== artigo.id).map((a) => a.titulo),
        render: renderizar(MenuLinks),
      }),
      /* eslint-enable react-hooks/refs */
      Markdown,
    ],
    [artigo.id],
  );

  const sujo = useRef(false);
  const pendente = useRef<{ titulo?: string; resumo?: string }>({});
  const espera = useRef(0);
  const editorRef = useRef<Editor | null>(null);

  const salvarAgora = useCallback(
    async (keepalive = false) => {
      window.clearTimeout(espera.current);
      const ed = editorRef.current;
      const dados: { titulo?: string; resumo?: string; conteudo?: string } = { ...pendente.current };
      if (sujo.current && ed && !ed.isDestroyed) dados.conteudo = ed.getMarkdown();
      if (!Object.keys(dados).length) return;
      pendente.current = {};
      sujo.current = false;
      setEstado("salvando");
      try {
        const r = await fetch(`/api/avulsos/${artigo.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(dados),
          keepalive,
        });
        if (!r.ok) throw new Error();
        setEstado(sujo.current || Object.keys(pendente.current).length ? "editando" : "salvo");
      } catch {
        if (dados.conteudo !== undefined) sujo.current = true;
        pendente.current = {
          ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
          ...(dados.resumo !== undefined ? { resumo: dados.resumo } : {}),
          ...pendente.current,
        };
        setEstado("erro");
      }
    },
    [artigo.id],
  );

  const agendar = useCallback(() => {
    setEstado("editando");
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => salvarAgora(), 800);
  }, [salvarAgora]);

  const lerSecoes = useCallback((ed: Editor) => {
    const achadas: Secao[] = [];
    ed.state.doc.descendants((n, pos) => {
      if (n.type.name === "heading" && (n.attrs.level as number) <= 3) {
        achadas.push({ nivel: n.attrs.level as number, texto: n.textContent, pos });
      }
      return n.type.name !== "heading";
    });
    setSecoes(achadas);
    setPalavras(ed.storage.characterCount.words());
  }, []);

  const editor = useEditor(
    {
      extensions: extensoes,
      content: artigo.conteudo,
      contentType: "markdown",
      immediatelyRender: false,
      editable: editarInicial && pronto,
      editorProps: {
        attributes: { class: "texto-artigo", "aria-label": "Texto do artigo", spellcheck: "true" },
        // Escrevendo: clique põe o cursor; o [[link]] abre, e Ctrl+clique
        // abre endereço. Lendo, quem cuida dos cliques é o `onClickCapture`.
        handleClick: (view, _pos, evento) => {
          if (!view.editable) return false;
          const alvo = (evento.target as HTMLElement).closest("a");
          if (!alvo) return false;
          if (alvo.hasAttribute("data-link-interno")) {
            acoes.current.abrirLink(alvo.getAttribute("data-titulo") ?? "");
            return true;
          }
          const href = alvo.getAttribute("href");
          if (!href || (!evento.ctrlKey && !evento.metaKey)) return false;
          window.open(href, "_blank", "noopener,noreferrer");
          return true;
        },
      },
      onCreate: ({ editor: ed }) => {
        editorRef.current = ed;
        lerSecoes(ed);
        if (editarInicial && !artigo.conteudo.trim() && artigo.titulo === SEM_TITULO) {
          campoTitulo.current?.focus();
        }
      },
      onUpdate: ({ editor: ed }) => {
        sujo.current = true;
        agendar();
        lerSecoes(ed);
      },
    },
    [extensoes],
  );

  useEffect(() => {
    editor?.setEditable(editando);
  }, [editor, editando]);

  useEffect(() => {
    const sair = () => {
      if (sujo.current || Object.keys(pendente.current).length) salvarAgora(true);
    };
    window.addEventListener("pagehide", sair);
    return () => {
      window.removeEventListener("pagehide", sair);
      sair();
    };
  }, [salvarAgora]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        salvarAgora();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [salvarAgora]);

  function mudarTitulo(valor: string) {
    setTitulo(valor);
    pendente.current.titulo = valor.trim() || SEM_TITULO;
    titulosRef.current = titulosRef.current.map((a) =>
      a.id === artigo.id ? { ...a, titulo: valor.trim() || SEM_TITULO } : a,
    );
    agendar();
  }

  function mudarResumo(valor: string) {
    setResumo(valor);
    pendente.current.resumo = valor.trim();
    agendar();
  }

  /* ---------------- links entre artigos ---------------- */

  useEffect(() => {
    acoes.current.abrirLink = async (t) => {
      const alvo = titulosRef.current.find((a) => chaveTitulo(a.titulo) === chaveTitulo(t));
      await salvarAgora();
      if (alvo) {
        if (alvo.id !== artigo.id) router.push(`/artigos/${alvo.id}`);
        return;
      }
      if (!t.trim()) return;
      // Link para artigo que ainda não existe: clicar cria, como no Obsidian.
      const r = await fetch("/api/avulsos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: "escrever", categoria: artigo.categoria?.id ?? null }),
      });
      if (!r.ok) return;
      const { id } = (await r.json()) as { id: string };
      await fetch(`/api/avulsos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo: t.trim().slice(0, 200) }),
      });
      router.push(`/artigos/${id}?editar=1`);
    };
  });

  /// Lendo: o link de artigo abre o artigo; o resto abre noutra aba.
  function cliqueLendo(e: React.MouseEvent) {
    if (editando) return;
    const alvo = (e.target as HTMLElement).closest("a");
    if (!alvo) return;
    if (alvo.hasAttribute("data-link-interno")) {
      e.preventDefault();
      acoes.current.abrirLink(alvo.getAttribute("data-titulo") ?? "");
      return;
    }
    const href = alvo.getAttribute("href");
    if (!href) return;
    e.preventDefault();
    if (href.startsWith("/")) router.push(href);
    else window.open(href, "_blank", "noopener,noreferrer");
  }

  /* ---------------- onde parou ---------------- */

  /// A pessoa mexeu na página (roda, teclado, toque, barra de rolagem). Só
  /// então o progresso é dela: rolagem do navegador ao recarregar, ou a
  /// nossa ao retomar, não conta.
  const mexeu = useRef(false);
  const restaurado = useRef(false);

  useEffect(() => {
    const marcar = () => {
      mexeu.current = true;
    };
    const eventos = ["wheel", "touchmove", "keydown", "mousedown"] as const;
    for (const e of eventos) window.addEventListener(e, marcar, { passive: true });
    return () => {
      for (const e of eventos) window.removeEventListener(e, marcar);
    };
  }, []);

  // Volta para onde parou, assim que o texto estiver desenhado na página.
  useEffect(() => {
    if (!editor || restaurado.current || editando || !pronto) return;
    restaurado.current = true;
    const p = artigo.progresso;
    if (p <= 0.02 || p >= 0.97 || artigo.lido) return;
    const t = window.setTimeout(() => {
      const el = folha.current;
      if (!el || mexeu.current) return;
      const r = el.getBoundingClientRect();
      const topo = r.top + window.scrollY;
      window.scrollTo({ top: topo + p * (r.height - window.innerHeight) });
      setRetomado(true);
      window.setTimeout(() => setRetomado(false), 7000);
    }, 120);
    return () => window.clearTimeout(t);
  }, [editor, editando, pronto, artigo.progresso, artigo.lido]);

  // Quanto já leu: o quanto da folha passou pela tela. Só com o texto já
  // desenhado — antes dele a folha é curta e a conta daria 100%.
  useEffect(() => {
    if (!pronto || !editor) return;
    let quadro = 0;
    const medir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const el = folha.current;
        if (!el || editor.isDestroyed || editor.isEmpty) return;
        const r = el.getBoundingClientRect();
        const total = r.height - window.innerHeight;
        setProgresso(total <= 0 ? 1 : Math.min(1, Math.max(0, -r.top / total)));
      });
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
      cancelAnimationFrame(quadro);
    };
  }, [pronto, editor]);

  // Guarda onde parou (só lendo, e só depois de a pessoa mexer), e marca
  // como lido quando chega ao fim.
  const ultimoSalvo = useRef(artigo.progresso);
  useEffect(() => {
    if (editando || !pronto || !mexeu.current) return;
    if (progresso >= 0.97 && !lido) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLido(true);
      fetch(`/api/avulsos/${artigo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lido: true, progresso: 1 }),
      }).catch(() => {});
      ultimoSalvo.current = 1;
      return;
    }
    if (Math.abs(progresso - ultimoSalvo.current) < 0.01) return;
    const t = window.setTimeout(() => {
      ultimoSalvo.current = progresso;
      fetch(`/api/avulsos/${artigo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progresso }),
        keepalive: true,
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(t);
  }, [progresso, editando, pronto, lido, artigo.id]);

  async function marcarLido(valor: boolean) {
    setLido(valor);
    await fetch(`/api/avulsos/${artigo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(valor ? { lido: true } : { lido: false, progresso: 0 }),
    }).catch(() => {});
  }

  /* ---------------- sumário ---------------- */

  const [secaoAtiva, setSecaoAtiva] = useState<number | null>(null);
  useEffect(() => {
    if (!editor || !secoes.length) return;
    let quadro = 0;
    const medir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        let atual: number | null = null;
        for (const s of secoes) {
          const el = editor.view.nodeDOM(s.pos) as HTMLElement | null;
          if (el && el.getBoundingClientRect().top <= 140) atual = s.pos;
        }
        setSecaoAtiva(atual);
      });
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    return () => {
      window.removeEventListener("scroll", medir);
      cancelAnimationFrame(quadro);
    };
  }, [editor, secoes]);

  function irParaSecao(s: Secao) {
    const el = editor?.view.nodeDOM(s.pos) as HTMLElement | null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------------- conversa ---------------- */

  // Lendo, selecionar um trecho da folha mostra "Perguntar" em cima dele.
  useEffect(() => {
    if (editando || !pronto) return;
    const ver = () => {
      const sel = window.getSelection();
      const texto = sel?.toString().trim() ?? "";
      if (!sel || !sel.rangeCount || texto.length < 3 || !folha.current?.contains(sel.anchorNode)) {
        setSelecao(null);
        return;
      }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      // Perto da barra do topo, a bolha vai embaixo do trecho.
      const acima = r.top > 110;
      setSelecao({
        texto: texto.slice(0, 3000),
        x: r.left + r.width / 2,
        y: acima ? r.top - 8 : r.bottom + 8,
        acima,
      });
    };
    // Depois do clique: um clique fora limpa a seleção antes de conferir.
    const soltar = () => window.setTimeout(ver, 0);
    const sumir = () => setSelecao(null);
    document.addEventListener("mouseup", soltar);
    document.addEventListener("keyup", soltar);
    window.addEventListener("scroll", sumir, { passive: true });
    return () => {
      document.removeEventListener("mouseup", soltar);
      document.removeEventListener("keyup", soltar);
      window.removeEventListener("scroll", sumir);
      setSelecao(null);
    };
  }, [editando, pronto]);

  function perguntarDoTrecho() {
    if (!selecao) return;
    setTrecho(selecao.texto);
    setConversa(true);
    window.getSelection()?.removeAllRanges();
    setSelecao(null);
  }

  /// O artigo inteiro o servidor já manda; daqui vai só onde a pessoa está.
  async function obterContexto() {
    const secao = secoes.find((s) => s.pos === secaoAtiva)?.texto;
    const onde = [
      secao ? `seção “${secao}”` : "",
      !editando ? `${Math.round(progresso * 100)}% do artigo` : "",
    ]
      .filter(Boolean)
      .join(", ");
    return { onde, textoDaPagina: null };
  }

  /* ---------------- menu ---------------- */

  function markdownCompleto() {
    const corpo = editor && !editor.isDestroyed ? editor.getMarkdown() : artigo.conteudo;
    const linhaFina = resumo.trim() ? `*${resumo.trim()}*\n\n` : "";
    return `# ${titulo.trim() || SEM_TITULO}\n\n${linhaFina}${corpo}\n`;
  }

  function baixar() {
    const blob = new Blob([markdownCompleto()], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(titulo.trim() || SEM_TITULO).replace(/[\\/:*?"<>|]+/g, "").slice(0, 80)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function apagar() {
    window.clearTimeout(espera.current);
    sujo.current = false;
    pendente.current = {};
    await fetch(`/api/avulsos/${artigo.id}`, { method: "DELETE" });
    router.push("/artigos");
  }

  async function refazer() {
    window.clearTimeout(espera.current);
    sujo.current = false;
    pendente.current = {};
    await fetch(`/api/avulsos/${artigo.id}/refazer`, { method: "POST" });
    window.scrollTo({ top: 0 });
    router.refresh();
  }

  const minutos = minutosDeLeitura(palavras);
  const faltam = Math.max(1, Math.round(minutos * (1 - progresso)));

  return (
    <div className="min-h-dvh" style={{ "--letra": `${letra}px` } as React.CSSProperties}>
      <Cabecalho
        artigo={artigo}
        titulo={titulo}
        estado={estado}
        editando={editando}
        setEditando={(v) => {
          if (!v) salvarAgora();
          setEditando(v);
        }}
        progresso={pronto && !editando ? progresso : 0}
        letra={letra}
        mudarLetra={mudarLetra}
        copiar={() => navigator.clipboard.writeText(markdownCompleto())}
        baixar={baixar}
        apagar={apagar}
        refazer={refazer}
        conversando={conversa}
        alternarConversa={() => setConversa((c) => !c)}
      />

      {editando && editor && (
        <div className={`sticky top-14 z-20 px-6 pt-3 ${conversa ? "lg:pr-[25.5rem]" : ""}`}>
          <div className="mx-auto max-w-[54rem]">
            <BarraFormatacao editor={editor} />
          </div>
        </div>
      )}

      {/* Com a conversa aberta, a folha abre espaço para ela em tela larga. */}
      <div
        className={`mx-auto flex max-w-[86rem] justify-center gap-10 px-6 ${conversa ? "lg:pr-[25.5rem]" : ""}`}
      >
        {/* Entrada só em opacidade, como no leitor de livros. */}
        <article
          ref={folha}
          className="folha-artigo leitura surgir mt-8 mb-20 w-full max-w-[54rem] min-w-0"
          onClickCapture={cliqueLendo}
        >
          <p className="t-mao text-[22px] text-margem-tinta">
            {artigo.categoria?.nome.toLocaleLowerCase("pt-BR") ?? "artigo"}
          </p>

          {editando ? (
            <>
              <textarea
                ref={campoTitulo}
                value={titulo}
                rows={1}
                onChange={(e) => mudarTitulo(e.target.value.replace(/\n/g, " "))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    editor?.commands.focus("start");
                  }
                }}
                aria-label="Título do artigo"
                placeholder={SEM_TITULO}
                className="mt-2 field-sizing-content w-full resize-none bg-transparent text-[36px] leading-[1.15] font-extrabold tracking-[-0.025em] text-tinta outline-none placeholder:text-tinta-3"
              />
              <textarea
                value={resumo}
                rows={1}
                onChange={(e) => mudarResumo(e.target.value.replace(/\n/g, " "))}
                aria-label="Linha fina"
                placeholder="Uma frase dizendo do que se trata (opcional)"
                className="mt-2 field-sizing-content w-full resize-none bg-transparent text-[18px] leading-snug text-tinta-2 outline-none placeholder:text-tinta-3"
              />
            </>
          ) : (
            <>
              <h1 className="mt-2 text-[36px] leading-[1.15] font-extrabold tracking-[-0.025em] text-balance text-tinta">
                {titulo.trim() || SEM_TITULO}
              </h1>
              {resumo.trim() && (
                <p className="mt-3 text-[18px] leading-snug text-pretty text-tinta-2">{resumo}</p>
              )}
            </>
          )}

          <p className="t-meta mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-tinta-2">
            <span>
              {artigo.origem === "youtube"
                ? (artigo.autor ?? "Vídeo")
                : artigo.origem === "texto"
                  ? "Texto colado"
                  : "Escrito por você"}
            </span>
            {pronto && palavras > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{minutos} min de leitura</span>
              </>
            )}
            {artigo.idiomaOriginal && (
              <>
                <span aria-hidden="true">·</span>
                <span>traduzido do {IDIOMAS[artigo.idiomaOriginal] ?? artigo.idiomaOriginal}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{artigo.criadoEm}</span>
          </p>

          <div className="onda-cima mt-7 pt-7">
            {artigo.estado === "gerando" ? (
              <SendoEscrito id={artigo.id} origem={artigo.origem} />
            ) : artigo.estado === "erro" ? (
              <div className="py-10 text-center">
                <p className="t-mao text-[28px] text-perigo">não deu certo ✗</p>
                <p className="t-corpo mx-auto mt-3 max-w-md text-tinta-2">{artigo.erro}</p>
                {artigo.temOriginal && (
                  <button
                    type="button"
                    onClick={refazer}
                    className="mt-5 h-10 rounded-full bg-acento px-5 text-[13px] font-semibold text-white hover:bg-acento-forte"
                  >
                    Tentar de novo
                  </button>
                )}
              </div>
            ) : (
              <div className="editor-artigo" data-modo={editando ? "editar" : "ler"}>
                {editor ? (
                  <>
                    <EditorContent editor={editor} />
                    {editando && <MenuSelecao editor={editor} />}
                  </>
                ) : (
                  <p className="t-meta text-tinta-2">abrindo o artigo…</p>
                )}
              </div>
            )}
          </div>

          {pronto && !editando && editor && (
            <footer className="onda-cima mt-12 pt-8 text-center">
              <p className={`t-mao text-[30px] ${lido ? "text-verde" : ""}`}>
                {lido ? "lido! ✓" : "fim."}
              </p>
              {!lido && (
                <button
                  type="button"
                  onClick={() => marcarLido(true)}
                  className="mt-3 rounded-full border-[1.5px] border-fio-forte px-4 py-1.5 text-[13px] font-semibold text-tinta hover:border-acento hover:text-acento-forte"
                >
                  Marcar como lido
                </button>
              )}
              {proximo && (
                <Link
                  href={`/artigos/${proximo.id}`}
                  className="group mx-auto mt-8 block max-w-md rounded-xl border border-fio bg-papel-cartao px-5 py-4 text-left hover:border-fio-forte"
                >
                  <span className="t-meta text-tinta-2">próximo da pilha →</span>
                  <span className="mt-1 block text-[15px] leading-snug font-bold text-tinta group-hover:text-acento-forte">
                    {proximo.titulo}
                  </span>
                </Link>
              )}
            </footer>
          )}
        </article>

        {/* Sumário ao lado, só em tela larga: a folha não pode encolher. Com
            a conversa aberta, sai para dar lugar a ela. */}
        {secoes.length > 1 && !editando && !conversa && (
          <aside className="sticky top-24 mt-8 hidden w-56 shrink-0 self-start xl:block" aria-label="Sumário">
            <p className="t-mao text-[22px]">neste artigo</p>
            <p className="t-meta mt-1 text-tinta-2">
              {progresso >= 0.97 ? "chegou ao fim" : `${Math.round(progresso * 100)}% · faltam ${faltam} min`}
            </p>
            <nav className="mt-4">
              <ul className="space-y-0.5 border-l border-fio">
                {secoes.map((s) => (
                  <li key={s.pos}>
                    <button
                      type="button"
                      onClick={() => irParaSecao(s)}
                      aria-current={s.pos === secaoAtiva ? "location" : undefined}
                      style={{ paddingLeft: `${12 + (s.nivel - Math.min(...secoes.map((x) => x.nivel))) * 12}px` }}
                      className={`-ml-px w-full border-l-2 py-1 pr-2 text-left text-[12.5px] leading-snug transition-colors ${
                        s.pos === secaoAtiva
                          ? "border-acento font-semibold text-acento-forte"
                          : "border-transparent text-tinta-2 hover:text-tinta"
                      }`}
                    >
                      {s.texto || "sem nome"}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        )}
      </div>

      {conversa && pronto && (
        <aside
          aria-label="Conversa sobre o artigo"
          className="tema-artigo surgir fixed top-14 right-0 bottom-0 z-30 flex w-full flex-col border-l border-fio bg-papel-cartao text-tinta shadow-[-12px_0_32px_-24px_rgb(31_36_48/0.35)] sm:w-[24rem]"
        >
          <div className="flex items-center gap-2 px-4 pt-3 pb-2">
            <h2 className="t-mao flex-1 text-[22px]">conversa</h2>
            <button
              type="button"
              onClick={() => setConversa(false)}
              aria-label="Fechar"
              title="Fechar"
              className="leitor-icone size-8"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden px-4">
            <Parceiro
              endereco={`/api/avulsos/${artigo.id}/parceiro`}
              sobre="artigo"
              obterContexto={obterContexto}
              trecho={trecho}
              aoLimparTrecho={() => setTrecho(null)}
            />
          </div>
        </aside>
      )}

      {selecao && (
        <button
          type="button"
          // Sem roubar a seleção antes do clique.
          onMouseDown={(e) => e.preventDefault()}
          onClick={perguntarDoTrecho}
          style={{ left: selecao.x, top: selecao.y }}
          className={`fixed z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#1f2430] px-3 py-1.5 text-[12.5px] font-semibold text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.5)] hover:bg-black ${
            selecao.acima ? "-translate-y-full" : ""
          }`}
        >
          <MessagesSquare className="size-3.5" aria-hidden="true" /> Perguntar
        </button>
      )}

      {retomado && (
        <div
          role="status"
          className="surgir fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#1f2430] py-1 pr-1 pl-4 text-[13px] text-white shadow-[0_10px_28px_-10px_rgb(0_0_0/0.5)]"
        >
          <span>continuando de onde você parou</span>
          <button
            type="button"
            onClick={() => {
              setRetomado(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="ml-2 rounded-full px-3 py-1.5 font-semibold text-[#9db8ff] hover:bg-white/10"
          >
            Ir pro começo
          </button>
        </div>
      )}
    </div>
  );
}

/* ====================================================================== */

function Cabecalho({
  artigo,
  titulo,
  estado,
  editando,
  setEditando,
  progresso,
  letra,
  mudarLetra,
  copiar,
  baixar,
  apagar,
  refazer,
  conversando,
  alternarConversa,
}: {
  artigo: Artigo;
  titulo: string;
  estado: Estado;
  editando: boolean;
  setEditando: (v: boolean) => void;
  progresso: number;
  letra: number;
  mudarLetra: (passo: -1 | 1) => void;
  copiar: () => void;
  baixar: () => void;
  apagar: () => void;
  refazer: () => void;
  conversando: boolean;
  alternarConversa: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirmando, setConfirmando] = useState<"apagar" | "refazer" | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [original, setOriginal] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const pronto = artigo.estado === "pronto";

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) {
        setMenu(false);
        setConfirmando(null);
      }
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [menu]);

  async function verOriginal() {
    setMenu(false);
    const r = await fetch(`/api/avulsos/${artigo.id}`).catch(() => null);
    const dados = r?.ok ? ((await r.json()) as { original: string | null }) : null;
    setOriginal(dados?.original ?? "");
  }

  const icone =
    "flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta disabled:opacity-40";

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-fio-areia bg-areia/95 px-4 backdrop-blur">
      <Link
        href="/artigos"
        className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] text-tinta-2 hover:bg-barra hover:text-tinta"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Artigos
      </Link>

      <nav aria-label="Onde você está" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
        {artigo.categoria && (
          <>
            <span className="shrink-0 text-tinta-2">{artigo.categoria.nome}</span>
            <span aria-hidden="true" className="text-tinta-3">/</span>
          </>
        )}
        <span className="truncate font-semibold text-tinta">{titulo.trim() || SEM_TITULO}</span>
      </nav>

      {editando && (
        <span
          aria-live="polite"
          className={`t-meta shrink-0 ${estado === "erro" ? "text-perigo" : "text-tinta-2"}`}
        >
          {estado === "salvo"
            ? "salvo"
            : estado === "salvando"
              ? "salvando…"
              : estado === "erro"
                ? "não salvou — Ctrl+S tenta de novo"
                : "editando…"}
        </span>
      )}

      {!editando && pronto && (
        <div role="group" aria-label="Tamanho da letra" className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => mudarLetra(-1)}
            disabled={letra <= LETRAS[0]}
            aria-label="Letra menor"
            className={`${icone} text-[12px] font-bold`}
          >
            A
          </button>
          <button
            type="button"
            onClick={() => mudarLetra(1)}
            disabled={letra >= LETRAS[LETRAS.length - 1]}
            aria-label="Letra maior"
            className={`${icone} text-[17px] font-bold`}
          >
            A
          </button>
        </div>
      )}

      {pronto && (
        <button
          type="button"
          onClick={alternarConversa}
          aria-pressed={conversando}
          title="Conversar com a IA sobre o artigo"
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] ${
            conversando
              ? "bg-acento-fundo font-semibold text-acento-forte"
              : "text-tinta-2 hover:bg-barra hover:text-tinta"
          }`}
        >
          <MessagesSquare className="size-3.5" aria-hidden="true" /> Conversar
        </button>
      )}

      <div role="group" aria-label="Modo" className="flex shrink-0 rounded-full bg-barra p-0.5">
        {(
          [
            [false, "Ler", Eye],
            [true, "Editar", PenLine],
          ] as const
        ).map(([valor, rotulo, I]) => (
          <button
            key={rotulo}
            type="button"
            disabled={!pronto}
            aria-pressed={editando === valor}
            onClick={() => setEditando(valor)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] disabled:opacity-50 ${
              editando === valor ? "bg-papel-cartao font-semibold text-tinta shadow-sm" : "text-tinta-2"
            }`}
          >
            <I className="size-3.5" aria-hidden="true" /> {rotulo}
          </button>
        ))}
      </div>

      <div ref={caixa} className="relative">
        <button
          type="button"
          aria-label="Mais opções"
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => {
            setMenu((m) => !m);
            setConfirmando(null);
          }}
          className={icone}
        >
          <Ellipsis className="size-4" aria-hidden="true" />
        </button>
        {menu && (
          <div role="menu" className="menu-flutuante absolute top-full right-0 z-40 mt-1 w-60">
            <button
              type="button"
              role="menuitem"
              className="item-menu"
              disabled={!pronto}
              onClick={() => {
                copiar();
                setCopiado(true);
                window.setTimeout(() => setCopiado(false), 1500);
              }}
            >
              <Copy className="size-4 text-tinta-2" aria-hidden="true" />
              {copiado ? "Copiado!" : "Copiar em Markdown"}
            </button>
            <button
              type="button"
              role="menuitem"
              className="item-menu"
              disabled={!pronto}
              onClick={() => {
                baixar();
                setMenu(false);
              }}
            >
              <Download className="size-4 text-tinta-2" aria-hidden="true" /> Baixar .md
            </button>
            {artigo.temOriginal && (
              <>
                {artigo.videoId && (
                  <a
                    href={`https://www.youtube.com/watch?v=${artigo.videoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    className="item-menu"
                    onClick={() => setMenu(false)}
                  >
                    <ExternalLink className="size-4 text-tinta-2" aria-hidden="true" /> Abrir o vídeo no YouTube
                  </a>
                )}
                <button type="button" role="menuitem" className="item-menu" onClick={verOriginal}>
                  <FileText className="size-4 text-tinta-2" aria-hidden="true" />
                  {artigo.origem === "youtube" ? "Ver a transcrição" : "Ver o texto original"}
                </button>
                {artigo.estado !== "gerando" && (
                  <button
                    type="button"
                    role="menuitem"
                    className={`item-menu ${confirmando === "refazer" ? "bg-acento-fundo font-semibold text-acento-forte" : ""}`}
                    onClick={() => {
                      if (confirmando !== "refazer") return setConfirmando("refazer");
                      setMenu(false);
                      refazer();
                    }}
                  >
                    <RotateCcw className="size-4 text-tinta-2" aria-hidden="true" />
                    {confirmando === "refazer" ? "Clique de novo — perde o que editou" : "Refazer com a IA"}
                  </button>
                )}
              </>
            )}
            <div className="my-1 h-px bg-fio" />
            <button
              type="button"
              role="menuitem"
              className={`item-menu ${confirmando === "apagar" ? "bg-perigo-fundo font-semibold text-perigo" : "text-perigo"}`}
              onClick={() => (confirmando === "apagar" ? apagar() : setConfirmando("apagar"))}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {confirmando === "apagar" ? "Clique de novo para apagar" : "Apagar artigo"}
            </button>
          </div>
        )}
      </div>

      {/* Quanto já leu: um fio azul no pé da barra, como no Kindle. */}
      <span
        aria-hidden="true"
        className="absolute bottom-[-1px] left-0 h-[2px] bg-acento transition-[width] duration-150"
        style={{ width: `${Math.round(progresso * 100)}%` }}
      />

      {original !== null &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Original"
            onClick={(e) => e.target === e.currentTarget && setOriginal(null)}
            className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-tinta/35 p-6"
          >
            <div className="surgir relative my-auto w-[min(46rem,100%)] rounded-xl border border-fio bg-papel-cartao p-7 shadow-[0_18px_44px_-14px_rgba(35,32,26,.35)]">
              <button
                type="button"
                onClick={() => setOriginal(null)}
                aria-label="Fechar"
                className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
              <p className="t-mao text-[22px] text-margem-tinta">
                {artigo.origem === "youtube" ? "a transcrição, do jeito que veio" : "o texto, do jeito que veio"}
              </p>
              <pre className="mt-4 max-h-[70vh] overflow-auto text-[13px] leading-relaxed whitespace-pre-wrap text-tinta">
                {original || "vazio"}
              </pre>
            </div>
          </div>,
          document.body,
        )}
    </header>
  );
}

/// Enquanto a IA escreve: o texto aparece conforme chega, com o cursor
/// piscando no fim. Quando termina, a página recarrega com o editor.
function SendoEscrito({ id, origem }: { id: string; origem: Origem }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [naFila, setNaFila] = useState(false);

  useEffect(() => {
    let vivo = true;
    const olhar = async () => {
      const r = await fetch(`/api/avulsos/andamento?ids=${id}&texto=1`).catch(() => null);
      if (!r?.ok || !vivo) return;
      const [a] = (await r.json()) as { estado: string; texto?: string; naFila: boolean }[];
      if (!a) return;
      if (a.estado !== "gerando") {
        router.refresh();
        return;
      }
      setNaFila(a.naFila);
      setTexto(a.texto ?? "");
    };
    olhar();
    const t = window.setInterval(olhar, 1500);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, [id, router]);

  // O que o leitor de Markdown simples não conhece vira o mais próximo:
  // destaque "> [!tipo] Título" vira citação com o título em negrito, e o
  // marca-texto "==x==" some até o editor assumir.
  const markdown = texto
    .replace(/^> ?\[![^\]]+\][ \t]*(.*)$/gm, (_, t: string) => (t ? `> **${t}**` : ">"))
    .replace(/==([^=\n]+)==/g, "$1")

  if (!texto) {
    return (
      <div className="py-10 text-center">
        <p className="t-mao text-[28px]">{naFila ? "na fila…" : "a IA tá lendo…"}</p>
        <p className="t-corpo mx-auto mt-3 max-w-sm text-tinta-2">
          {naFila
            ? "Tem outro artigo sendo escrito antes deste. Pode sair da página: ele fica pronto sozinho."
            : origem === "youtube"
              ? "Lendo a legenda inteira do vídeo antes de começar a escrever. Pode sair da página: ele fica pronto sozinho."
              : "Lendo o texto antes de começar a escrever. Pode sair da página: ele fica pronto sozinho."}
        </p>
      </div>
    );
  }

  return (
    <div className="editor-artigo" data-modo="ler" aria-busy="true">
      <div className="ProseMirror sendo-escrito">
        <ReactMarkdown>{markdown}</ReactMarkdown>
      </div>
    </div>
  );
}
