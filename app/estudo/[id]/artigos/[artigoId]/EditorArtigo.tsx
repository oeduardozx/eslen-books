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
  BookOpen,
  Copy,
  Download,
  Ellipsis,
  Eye,
  FileText,
  Highlighter,
  PanelLeft,
  PanelRight,
  PenLine,
  Plus,
  Quote,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BarraFormatacao, { MenuSelecao } from "./BarraFormatacao";
import { criarComandos } from "./comandos";
import {
  chaveTitulo,
  Comandos,
  Destaque,
  LinkInterno,
  MarcaTexto,
  SugestaoLinks,
} from "./extensoes";
import { MenuComandos, MenuLinks, renderizar } from "./ListaSugestoes";

type Livro = { id: string; title: string; author: string | null; format: string };
type Aberto = { id: string; titulo: string; conteudo: string; atualizadoEm: string };
type ItemArtigo = { id: string; titulo: string; atualizadoEm: string };
type Grifo = { id: string; texto: string; nota: string | null; cor: string; pagina: number | null };
type Titulo = { nivel: number; texto: string; pos: number };
type Estado = "salvo" | "salvando" | "editando" | "erro";

const SEM_TITULO = "Sem título";

/// O editor sempre deixa um parágrafo vazio no fim (para dar onde clicar),
/// e o Markdown guarda parágrafo vazio como "&nbsp;". No fim do texto isso
/// só acumularia a cada vez que o artigo abre.
const semFimVazio = (md: string) => `${md.replace(/(?:\s|&nbsp;|\u00a0)+$/, "")}\n`;

const CHAVE_PAINEIS = "eslen_artigo_paineis";

/// O artigo aberto na página inteira. O texto é escrito já formatado — "## "
/// vira seção, "- " vira lista, "/" abre os comandos, "[[" liga a outro
/// artigo do livro — e fica guardado em Markdown, salvo sozinho.
export default function EditorArtigo({
  livro,
  artigo,
  artigos: artigosIniciais,
  grifos,
}: {
  livro: Livro;
  artigo: Aberto;
  artigos: ItemArtigo[];
  grifos: Grifo[];
}) {
  const router = useRouter();
  const [titulo, setTitulo] = useState(artigo.titulo === SEM_TITULO ? "" : artigo.titulo);
  const [artigos, setArtigos] = useState(artigosIniciais);
  const [estado, setEstado] = useState<Estado>("salvo");
  const [lendo, setLendo] = useState(false);
  const [esquerda, setEsquerda] = useState(true);
  const [direita, setDireita] = useState(true);
  const [aba, setAba] = useState<"sumario" | "grifos">("sumario");
  const [titulos, setTitulos] = useState<Titulo[]>([]);
  const [contagem, setContagem] = useState({ palavras: 0, caracteres: 0 });

  const rolagem = useRef<HTMLDivElement>(null);
  const campoTitulo = useRef<HTMLInputElement>(null);

  // Os plugins do editor nascem uma vez só; o que eles leem do componente
  // passa por refs para não ficar congelado no primeiro render.
  const artigosRef = useRef(artigos);
  const acoes = useRef<{
    abrirLink: (titulo: string) => void;
    abrirEndereco: (href: string) => void;
    abrirGrifos: () => void;
  }>({ abrirLink: () => {}, abrirEndereco: () => {}, abrirGrifos: () => {} });

  useEffect(() => {
    try {
      const p = JSON.parse(window.localStorage.getItem(CHAVE_PAINEIS) ?? "{}");
      // localStorage só existe depois de montar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (typeof p.esquerda === "boolean") setEsquerda(p.esquerda);
      if (typeof p.direita === "boolean") setDireita(p.direita);
    } catch {}
  }, []);

  function mudarPaineis(m: { esquerda?: boolean; direita?: boolean }) {
    if (m.esquerda !== undefined) setEsquerda(m.esquerda);
    if (m.direita !== undefined) setDireita(m.direita);
    try {
      const atual = JSON.parse(window.localStorage.getItem(CHAVE_PAINEIS) ?? "{}");
      window.localStorage.setItem(CHAVE_PAINEIS, JSON.stringify({ ...atual, ...m }));
    } catch {}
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
      TaskItem.configure({
        nested: true,
        a11y: {
          checkboxLabel: (n, feita) =>
            `${feita ? "Desmarcar" : "Marcar"}: ${n.textContent || "tarefa vazia"}`,
        },
      }),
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
      // durante a renderização — é assim que os plugins, criados uma vez,
      // enxergam a lista de artigos atual.
      /* eslint-disable react-hooks/refs */
      LinkInterno.configure({
        existe: (t) => artigosRef.current.some((a) => chaveTitulo(a.titulo) === chaveTitulo(t)),
      }),
      Comandos.configure({
        itens: criarComandos({ abrirGrifos: () => acoes.current.abrirGrifos() }),
        render: renderizar(MenuComandos),
      }),
      SugestaoLinks.configure({
        titulos: () =>
          artigosRef.current.filter((a) => a.id !== artigo.id).map((a) => a.titulo),
        render: renderizar(MenuLinks),
      }),
      /* eslint-enable react-hooks/refs */
      Markdown,
    ],
    [artigo.id],
  );

  const sujo = useRef(false);
  const tituloPendente = useRef<string | null>(null);
  const espera = useRef(0);
  const editorRef = useRef<Editor | null>(null);

  const salvarAgora = useCallback(
    async (keepalive = false) => {
      window.clearTimeout(espera.current);
      const ed = editorRef.current;
      const dados: { titulo?: string; conteudo?: string } = {};
      if (tituloPendente.current !== null) dados.titulo = tituloPendente.current;
      if (sujo.current && ed && !ed.isDestroyed) dados.conteudo = semFimVazio(ed.getMarkdown());
      if (!Object.keys(dados).length) return;
      tituloPendente.current = null;
      sujo.current = false;
      setEstado("salvando");
      try {
        const r = await fetch(`/api/artigos/${artigo.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(dados),
          keepalive,
        });
        if (!r.ok) throw new Error();
        setEstado(sujo.current || tituloPendente.current !== null ? "editando" : "salvo");
      } catch {
        // Volta para a fila: a próxima digitação (ou Ctrl+S) tenta de novo.
        if (dados.conteudo !== undefined) sujo.current = true;
        if (dados.titulo !== undefined && tituloPendente.current === null) {
          tituloPendente.current = dados.titulo;
        }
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

  const lerTitulos = useCallback((ed: Editor) => {
    const achados: Titulo[] = [];
    ed.state.doc.descendants((n, pos) => {
      if (n.type.name === "heading") {
        achados.push({ nivel: n.attrs.level as number, texto: n.textContent, pos });
      }
      return n.type.name !== "heading";
    });
    setTitulos(achados);
    const cc = ed.storage.characterCount;
    setContagem({ palavras: cc.words(), caracteres: cc.characters() });
  }, []);

  const editor = useEditor(
    {
      extensions: extensoes,
      content: artigo.conteudo,
      contentType: "markdown",
      immediatelyRender: false,
      editorProps: {
        attributes: { class: "texto-artigo", "aria-label": "Texto do artigo", spellcheck: "true" },
        handleClick: (view, _pos, evento) => {
          const alvo = (evento.target as HTMLElement).closest("a");
          if (!alvo) return false;
          if (alvo.hasAttribute("data-link-interno")) {
            acoes.current.abrirLink(alvo.getAttribute("data-titulo") ?? "");
            return true;
          }
          const href = alvo.getAttribute("href");
          // Escrevendo, clique põe o cursor no link; Ctrl+clique abre.
          if (!href || (view.editable && !evento.ctrlKey && !evento.metaKey)) return false;
          evento.preventDefault();
          acoes.current.abrirEndereco(href);
          return true;
        },
      },
      onCreate: ({ editor: ed }) => {
        editorRef.current = ed;
        lerTitulos(ed);
        if (!artigo.conteudo.trim() && !titulo) campoTitulo.current?.focus();
      },
      onUpdate: ({ editor: ed }) => {
        sujo.current = true;
        agendar();
        lerTitulos(ed);
      },
    },
    [extensoes],
  );

  useEffect(() => {
    editor?.setEditable(!lendo);
  }, [editor, lendo]);

  // Salva o que faltar ao sair da página ou trocar de artigo.
  useEffect(() => {
    const sair = () => {
      if (sujo.current || tituloPendente.current !== null) salvarAgora(true);
    };
    window.addEventListener("pagehide", sair);
    return () => {
      window.removeEventListener("pagehide", sair);
      sair();
    };
  }, [salvarAgora]);

  // Ctrl+S salva na hora (e não abre o "salvar página" do navegador).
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

  // Título mudou (aqui ou num artigo criado pelo [[ ]]): os links quebrados
  // precisam ser pintados de novo.
  useEffect(() => {
    artigosRef.current = artigos;
    if (editor && !editor.isDestroyed) {
      editor.view.dispatch(editor.state.tr.setMeta("titulos", true));
    }
  }, [artigos, editor]);

  function mudarTitulo(valor: string) {
    setTitulo(valor);
    const final = valor.trim() || SEM_TITULO;
    tituloPendente.current = final;
    setArtigos((lista) => lista.map((a) => (a.id === artigo.id ? { ...a, titulo: final } : a)));
    agendar();
  }

  /* ---------------- navegação ---------------- */

  const irPara = useCallback(
    async (id: string) => {
      await salvarAgora();
      router.push(`/estudo/${livro.id}/artigos/${id}`);
    },
    [livro.id, router, salvarAgora],
  );

  async function novoArtigo(tituloNovo = SEM_TITULO) {
    const r = await fetch(`/api/livros/${livro.id}/artigos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: tituloNovo }),
    });
    if (!r.ok) return;
    const criado = (await r.json()) as ItemArtigo;
    setArtigos((l) => [criado, ...l]);
    await irPara(criado.id);
  }

  useEffect(() => {
    acoes.current.abrirLink = (t) => {
      const alvo = artigosRef.current.find((a) => chaveTitulo(a.titulo) === chaveTitulo(t));
      if (alvo) {
        if (alvo.id !== artigo.id) irPara(alvo.id);
      } else if (t.trim()) {
        // Link para artigo que ainda não existe: clicar cria, como no Obsidian.
        novoArtigo(t.trim());
      }
    };
    acoes.current.abrirEndereco = (href) => {
      if (href.startsWith("/")) {
        salvarAgora().then(() => router.push(href));
      } else {
        window.open(href, "_blank", "noopener,noreferrer");
      }
    };
    acoes.current.abrirGrifos = () => {
      mudarPaineis({ direita: true });
      setAba("grifos");
    };
  });

  async function apagar() {
    window.clearTimeout(espera.current);
    sujo.current = false;
    tituloPendente.current = null;
    await fetch(`/api/artigos/${artigo.id}`, { method: "DELETE" });
    router.push(`/estudo/${livro.id}?aba=artigos`);
  }

  function markdownCompleto() {
    const corpo = editor && !editor.isDestroyed ? semFimVazio(editor.getMarkdown()) : artigo.conteudo;
    return `# ${titulo.trim() || SEM_TITULO}\n\n${corpo}\n`;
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

  /* ---------------- grifos e sumário ---------------- */

  function citar(g: Grifo) {
    if (!editor) return;
    if (lendo) setLendo(false);
    const conteudo: object[] = [{ type: "paragraph", content: [{ type: "text", text: g.texto }] }];
    if (g.pagina) {
      conteudo.push({
        type: "paragraph",
        content: [
          { type: "text", text: "— " },
          {
            type: "text",
            text: `p. ${g.pagina}`,
            marks: [{ type: "link", attrs: { href: `/ler/${livro.id}?p=${g.pagina}` } }],
          },
        ],
      });
    }
    editor
      .chain()
      .focus()
      .insertContent([{ type: "blockquote", content: conteudo }, { type: "paragraph" }])
      .scrollIntoView()
      .run();
  }

  function irParaTitulo(t: Titulo) {
    if (!editor) return;
    const el = editor.view.nodeDOM(t.pos) as HTMLElement | null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!lendo) editor.chain().focus().setTextSelection(t.pos + 1 + t.texto.length).run();
  }

  const [tituloAtivo, setTituloAtivo] = useState<number | null>(null);
  useEffect(() => {
    const caixa = rolagem.current;
    if (!caixa || !editor) return;
    let quadro = 0;
    const medir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        const topo = caixa.getBoundingClientRect().top + 110;
        let atual: number | null = null;
        for (const t of titulos) {
          const el = editor.view.nodeDOM(t.pos) as HTMLElement | null;
          if (el && el.getBoundingClientRect().top <= topo) atual = t.pos;
        }
        setTituloAtivo(atual ?? titulos[0]?.pos ?? null);
      });
    };
    medir();
    caixa.addEventListener("scroll", medir, { passive: true });
    return () => {
      caixa.removeEventListener("scroll", medir);
      cancelAnimationFrame(quadro);
    };
  }, [editor, titulos]);

  const minutos = Math.max(1, Math.round(contagem.palavras / 200));

  return (
    <div className="flex h-dvh flex-col bg-papel">
      <Cabecalho
        livro={livro}
        titulo={titulo}
        estado={estado}
        lendo={lendo}
        setLendo={setLendo}
        esquerda={esquerda}
        direita={direita}
        mudarPaineis={mudarPaineis}
        baixar={baixar}
        copiar={() => navigator.clipboard.writeText(markdownCompleto())}
        apagar={apagar}
      />

      <div className="flex min-h-0 flex-1">
        {esquerda && (
          <PainelArtigos
            livro={livro}
            artigos={artigos}
            atual={artigo.id}
            abrir={irPara}
            novo={() => novoArtigo()}
          />
        )}

        <div ref={rolagem} className="relative min-w-0 flex-1 overflow-y-auto">
          {!lendo && editor && (
            <div className="sticky top-0 z-20 px-6 pt-3">
              <div className="mx-auto max-w-[50rem]">
                <BarraFormatacao editor={editor} />
              </div>
            </div>
          )}

          <article className="folha-artigo mx-auto mt-4 mb-16 max-w-[50rem]">
            <p aria-hidden="true" className="t-mao text-[20px] text-margem-tinta">
              {livro.title.length > 42 ? `${livro.title.slice(0, 42)}…` : livro.title}
            </p>
            <input
              ref={campoTitulo}
              value={titulo}
              onChange={(e) => mudarTitulo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "ArrowDown") {
                  e.preventDefault();
                  editor?.commands.focus("start");
                }
              }}
              readOnly={lendo}
              aria-label="Título do artigo"
              placeholder={SEM_TITULO}
              className="mt-1 w-full bg-transparent text-[34px] leading-tight font-extrabold tracking-[-0.02em] text-tinta outline-none placeholder:text-tinta-3"
            />
            <p className="t-meta mt-2 mb-6 text-tinta-2">
              {contagem.palavras} {contagem.palavras === 1 ? "palavra" : "palavras"} · {minutos} min
              de leitura
            </p>

            <div className="editor-artigo" data-modo={lendo ? "ler" : "editar"}>
              {editor ? (
                <>
                  <EditorContent editor={editor} />
                  <MenuSelecao editor={editor} />
                </>
              ) : (
                <p className="t-meta text-tinta-2">abrindo o artigo…</p>
              )}
            </div>
          </article>

          <p className="t-meta pointer-events-none sticky bottom-0 ml-auto w-fit rounded-tl-lg bg-papel/90 px-3 py-1.5 text-tinta-2 tabular-nums">
            {contagem.palavras} palavras · {contagem.caracteres} caracteres
          </p>
        </div>

        {direita && (
          <aside className="flex w-72 shrink-0 flex-col border-l border-fio bg-papel-cartao" aria-label="Sumário e grifos">
            <div role="tablist" className="flex gap-5 px-5 pt-4 pb-3">
              {(
                [
                  ["sumario", "Sumário", titulos.length],
                  ["grifos", "Grifos", grifos.length],
                ] as const
              ).map(([valor, rotulo, n]) => (
                <button
                  key={valor}
                  type="button"
                  role="tab"
                  aria-selected={aba === valor}
                  onClick={() => setAba(valor)}
                  className={`text-[13px] ${aba === valor ? "marca-texto font-semibold text-tinta" : "text-tinta-2 hover:text-tinta"}`}
                >
                  {rotulo}
                  <span className="ml-1.5 text-[11px] text-tinta-2 tabular-nums">{n}</span>
                </button>
              ))}
            </div>
            <div className="onda-cima min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-6">
              {aba === "sumario" ? (
                <Sumario titulos={titulos} ativo={tituloAtivo} ir={irParaTitulo} />
              ) : (
                <ListaGrifos grifos={grifos} livro={livro} citar={citar} />
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/* ====================================================================== */

function Cabecalho({
  livro,
  titulo,
  estado,
  lendo,
  setLendo,
  esquerda,
  direita,
  mudarPaineis,
  baixar,
  copiar,
  apagar,
}: {
  livro: Livro;
  titulo: string;
  estado: Estado;
  lendo: boolean;
  setLendo: (v: boolean) => void;
  esquerda: boolean;
  direita: boolean;
  mudarPaineis: (m: { esquerda?: boolean; direita?: boolean }) => void;
  baixar: () => void;
  copiar: () => void;
  apagar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) {
        setMenu(false);
        setConfirmando(false);
      }
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [menu]);

  const icone =
    "flex size-8 items-center justify-center rounded-full text-tinta-2 hover:bg-barra hover:text-tinta aria-pressed:text-acento";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-fio-areia bg-areia px-4">
      <Link
        href={`/estudo/${livro.id}?aba=artigos`}
        className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] text-tinta-2 hover:bg-barra hover:text-tinta"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Estudo
      </Link>
      <button
        type="button"
        aria-pressed={esquerda}
        title={esquerda ? "Esconder a lista de artigos" : "Mostrar a lista de artigos"}
        aria-label="Lista de artigos"
        onClick={() => mudarPaineis({ esquerda: !esquerda })}
        className={icone}
      >
        <PanelLeft className="size-4" aria-hidden="true" />
      </button>

      <nav aria-label="Onde você está" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
        <span className="max-w-[16rem] truncate text-tinta-2">{livro.title}</span>
        <span aria-hidden="true" className="text-tinta-3">/</span>
        <span className="text-tinta-2">Artigos</span>
        <span aria-hidden="true" className="text-tinta-3">/</span>
        <span className="truncate font-semibold text-tinta">{titulo.trim() || SEM_TITULO}</span>
      </nav>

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

      <div role="group" aria-label="Modo" className="flex shrink-0 rounded-full bg-barra p-0.5">
        {(
          [
            [false, "Escrever", PenLine],
            [true, "Ler", Eye],
          ] as const
        ).map(([valor, rotulo, I]) => (
          <button
            key={rotulo}
            type="button"
            aria-pressed={lendo === valor}
            onClick={() => setLendo(valor)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] ${
              lendo === valor ? "bg-papel-cartao font-semibold text-tinta shadow-sm" : "text-tinta-2"
            }`}
          >
            <I className="size-3.5" aria-hidden="true" /> {rotulo}
          </button>
        ))}
      </div>

      <button
        type="button"
        aria-pressed={direita}
        title={direita ? "Esconder sumário e grifos" : "Mostrar sumário e grifos"}
        aria-label="Sumário e grifos"
        onClick={() => mudarPaineis({ direita: !direita })}
        className={icone}
      >
        <PanelRight className="size-4" aria-hidden="true" />
      </button>

      <div ref={caixa} className="relative">
        <button
          type="button"
          aria-label="Mais opções"
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => {
            setMenu((m) => !m);
            setConfirmando(false);
          }}
          className={icone}
        >
          <Ellipsis className="size-4" aria-hidden="true" />
        </button>
        {menu && (
          <div role="menu" className="menu-flutuante absolute top-full right-0 z-40 mt-1 w-56">
            <Link href={`/ler/${livro.id}`} role="menuitem" className="item-menu">
              <BookOpen className="size-4 text-tinta-2" aria-hidden="true" /> Abrir o livro
            </Link>
            <button
              type="button"
              role="menuitem"
              className="item-menu"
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
              onClick={() => {
                baixar();
                setMenu(false);
              }}
            >
              <Download className="size-4 text-tinta-2" aria-hidden="true" /> Baixar .md
            </button>
            <div className="my-1 h-px bg-fio" />
            <button
              type="button"
              role="menuitem"
              className={`item-menu ${confirmando ? "bg-perigo-fundo font-semibold text-perigo" : "text-perigo"}`}
              onClick={() => (confirmando ? apagar() : setConfirmando(true))}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {confirmando ? "Clique de novo para apagar" : "Apagar artigo"}
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

function PainelArtigos({
  livro,
  artigos,
  atual,
  abrir,
  novo,
}: {
  livro: Livro;
  artigos: ItemArtigo[];
  atual: string;
  abrir: (id: string) => void;
  novo: () => void;
}) {
  const [busca, setBusca] = useState("");
  const q = chaveTitulo(busca);
  const visiveis = q ? artigos.filter((a) => chaveTitulo(a.titulo).includes(q)) : artigos;

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-fio bg-papel-cartao" aria-label="Artigos deste livro">
      <div className="flex items-center gap-2 px-4 pt-4">
        <p className="t-mao flex-1 text-[22px]">artigos</p>
        <button
          type="button"
          onClick={novo}
          title="Novo artigo"
          aria-label="Novo artigo"
          className="flex size-8 items-center justify-center rounded-full bg-acento text-white hover:bg-acento-forte"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="truncate px-4 text-[11.5px] text-tinta-2">{livro.title}</p>
      <label className="mx-3 mt-3 flex h-8 items-center gap-2 rounded-lg bg-barra px-2.5 text-tinta-2">
        <Search className="size-3.5 shrink-0" aria-hidden="true" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="buscar"
          aria-label="Buscar artigo"
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-tinta outline-none placeholder:text-tinta-2"
        />
      </label>
      <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {visiveis.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => abrir(a.id)}
              aria-current={a.id === atual ? "page" : undefined}
              className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] ${
                a.id === atual ? "bg-acento-fundo font-semibold text-acento-forte" : "text-tinta hover:bg-barra"
              }`}
            >
              <FileText className="mt-0.5 size-3.5 shrink-0 opacity-70" aria-hidden="true" />
              <span className="line-clamp-2">{a.titulo}</span>
            </button>
          </li>
        ))}
        {!visiveis.length && <li className="px-2.5 py-2 text-[12.5px] text-tinta-2">Nenhum artigo com esse nome.</li>}
      </ul>
    </aside>
  );
}

function Sumario({
  titulos,
  ativo,
  ir,
}: {
  titulos: Titulo[];
  ativo: number | null;
  ir: (t: Titulo) => void;
}) {
  if (!titulos.length) {
    return (
      <p className="px-2 pt-2 text-[12.5px] leading-relaxed text-tinta-2">
        Os títulos do artigo aparecem aqui. Comece uma linha com <kbd className="tecla">#</kbd>,{" "}
        <kbd className="tecla">##</kbd> ou <kbd className="tecla">###</kbd>.
      </p>
    );
  }
  const menor = Math.min(...titulos.map((t) => t.nivel));
  return (
    <nav aria-label="Sumário do artigo">
      <ul className="space-y-0.5">
        {titulos.map((t) => (
          <li key={t.pos}>
            <button
              type="button"
              onClick={() => ir(t)}
              aria-current={t.pos === ativo ? "location" : undefined}
              style={{ paddingLeft: `${10 + (t.nivel - menor) * 14}px` }}
              className={`w-full rounded-md border-l-2 py-1.5 pr-2 text-left text-[12.5px] leading-snug ${
                t.pos === ativo
                  ? "border-acento bg-acento-fundo/60 font-semibold text-acento-forte"
                  : `border-transparent hover:bg-barra ${t.nivel === menor ? "font-semibold text-tinta" : "text-tinta-2"}`
              }`}
            >
              {t.texto || <span className="text-tinta-3">sem nome</span>}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ListaGrifos({
  grifos,
  livro,
  citar,
}: {
  grifos: Grifo[];
  livro: Livro;
  citar: (g: Grifo) => void;
}) {
  const [busca, setBusca] = useState("");
  const q = chaveTitulo(busca);
  const visiveis = q
    ? grifos.filter((g) => chaveTitulo(`${g.texto} ${g.nota ?? ""}`).includes(q))
    : grifos;

  if (!grifos.length) {
    return (
      <div className="px-2 pt-2 text-[12.5px] leading-relaxed text-tinta-2">
        <Highlighter className="mb-2 size-5 text-tinta-3" aria-hidden="true" />
        Você ainda não grifou nada neste livro. Os grifos que fizer no leitor aparecem aqui para
        citar no artigo.
      </div>
    );
  }

  return (
    <>
      <label className="mb-2 flex h-8 items-center gap-2 rounded-lg bg-barra px-2.5 text-tinta-2">
        <Search className="size-3.5 shrink-0" aria-hidden="true" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="buscar nos grifos"
          aria-label="Buscar nos grifos"
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-tinta outline-none placeholder:text-tinta-2"
        />
      </label>
      <ul className="space-y-2">
        {visiveis.map((g) => (
          <li
            key={g.id}
            className="group rounded-lg border border-fio bg-papel-cartao p-2.5"
            style={{ borderLeft: `3px solid var(--caneta-${g.cor}, var(--grifo-forte))` }}
          >
            <p className="line-clamp-5 text-[12.5px] leading-relaxed text-tinta">{g.texto}</p>
            {g.nota && (
              <p className="mt-1.5 rounded bg-post-it px-2 py-1 text-[11.5px] leading-snug text-tinta-2">
                {g.nota}
              </p>
            )}
            <div className="mt-2 flex items-center gap-2">
              {g.pagina && (
                <Link
                  href={`/ler/${livro.id}?p=${g.pagina}`}
                  className="text-[11.5px] text-tinta-2 tabular-nums hover:text-acento hover:underline"
                >
                  p. {g.pagina}
                </Link>
              )}
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => citar(g)}
                className="flex items-center gap-1 rounded-full border border-fio-forte/60 px-2.5 py-0.5 text-[11.5px] font-semibold text-tinta hover:border-acento hover:text-acento"
              >
                <Quote className="size-3" aria-hidden="true" /> Citar
              </button>
            </div>
          </li>
        ))}
        {!visiveis.length && <li className="px-1 text-[12.5px] text-tinta-2">Nenhum grifo com isso.</li>}
      </ul>
    </>
  );
}
