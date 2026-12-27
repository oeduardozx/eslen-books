import { Extension, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ReactNodeViewRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import DestaqueVista from "./DestaqueVista";

/// As extensões do editor de artigo que não vêm prontas: marca-texto nas
/// quatro cores do leitor, blocos de destaque (os "callouts" do Obsidian),
/// link entre artigos do mesmo livro com [[título]] e o menu da barra "/".
/// Tudo guarda e lê Markdown, que é como o artigo fica no banco.

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    destaque: {
      alternarDestaque: (tipo: TipoDestaque) => ReturnType;
      mudarDestaque: (tipo: TipoDestaque) => ReturnType;
    };
    marcaTexto: {
      marcar: (cor: CorMarca) => ReturnType;
    };
  }
}

// ---------------------------------------------------------------------------
// Marca-texto

export const CORES_MARCA = ["amarelo", "verde", "azul", "rosa"] as const;
export type CorMarca = (typeof CORES_MARCA)[number];

/// O amarelo é o padrão e vira "==texto==", como no Obsidian; as outras
/// cores não têm sintaxe própria e ficam como <mark data-cor>.
export const MarcaTexto = Highlight.extend({
  addAttributes() {
    return {
      cor: {
        default: "amarelo",
        parseHTML: (el) => el.getAttribute("data-cor") ?? "amarelo",
        renderHTML: (a) => ({ "data-cor": a.cor }),
      },
    };
  },
  renderMarkdown: (node, h) => {
    const cor = (node.attrs?.cor as string) ?? "amarelo";
    const dentro = h.renderChildren(node);
    return cor === "amarelo" ? `==${dentro}==` : `<mark data-cor="${cor}">${dentro}</mark>`;
  },
  addCommands() {
    return {
      ...this.parent?.(),
      marcar:
        (cor) =>
        ({ editor, commands }) => {
          const atual = editor.getAttributes("highlight").cor;
          return editor.isActive("highlight") && atual === cor
            ? commands.unsetMark("highlight")
            : commands.setMark("highlight", { cor });
        },
    };
  },
});

// ---------------------------------------------------------------------------
// Destaque (callout)

export const TIPOS_DESTAQUE = [
  "nota",
  "definicao",
  "dica",
  "importante",
  "atencao",
  "exemplo",
  "pergunta",
  "resumo",
] as const;
export type TipoDestaque = (typeof TIPOS_DESTAQUE)[number];

/// Os nomes do Obsidian (em inglês) também valem ao ler.
const APELIDOS: Record<string, TipoDestaque> = {
  note: "nota",
  info: "nota",
  definition: "definicao",
  "definição": "definicao",
  tip: "dica",
  hint: "dica",
  success: "dica",
  important: "importante",
  danger: "importante",
  warning: "atencao",
  caution: "atencao",
  "atenção": "atencao",
  example: "exemplo",
  question: "pergunta",
  faq: "pergunta",
  help: "pergunta",
  summary: "resumo",
  abstract: "resumo",
  tldr: "resumo",
};

function tipoValido(bruto: string): TipoDestaque {
  const t = bruto.toLowerCase();
  return (TIPOS_DESTAQUE as readonly string[]).includes(t)
    ? (t as TipoDestaque)
    : (APELIDOS[t] ?? "nota");
}

export const Destaque = Node.create({
  name: "destaque",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tipo: {
        default: "nota",
        parseHTML: (el) => tipoValido(el.getAttribute("data-tipo") ?? "nota"),
        renderHTML: (a) => ({ "data-tipo": a.tipo }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-destaque]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-destaque": "" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DestaqueVista);
  },

  addCommands() {
    return {
      alternarDestaque:
        (tipo) =>
        ({ commands }) =>
          commands.toggleWrap(this.name, { tipo }),
      mudarDestaque:
        (tipo) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { tipo }),
    };
  },

  // "> [!dica]" e as linhas com ">" que vêm logo abaixo.
  markdownTokenizer: {
    name: "destaque",
    level: "block",
    start: (src: string) => {
      const i = src.search(/^ {0,3}> ?\[!/m);
      return i;
    },
    tokenize(src, _tokens, lexer) {
      const m = /^ {0,3}> ?\[!([^\]\s]+)\][ \t]*([^\n]*)(?:\n|$)((?: {0,3}>[^\n]*(?:\n|$))*)/.exec(src);
      if (!m) return;
      const titulo = m[2].trim();
      const corpo = m[3]
        .split("\n")
        .map((l) => l.replace(/^ {0,3}> ?/, ""))
        .join("\n");
      const texto = [titulo ? `**${titulo}**` : "", corpo].filter(Boolean).join("\n\n");
      return {
        type: "destaque",
        raw: m[0],
        tipo: tipoValido(m[1]),
        tokens: lexer.blockTokens(texto.trim() || " "),
      };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode(
      "destaque",
      { tipo: token.tipo },
      (h.parseBlockChildren ?? h.parseChildren)(token.tokens ?? []),
    ),

  renderMarkdown: (node, h) => {
    const corpo = h.renderChildren(node.content ?? [], "\n\n");
    const linhas = corpo.split("\n").map((l) => (l.trim() ? `> ${l}` : ">"));
    return `> [!${node.attrs?.tipo ?? "nota"}]\n${linhas.join("\n")}`;
  },
});

// ---------------------------------------------------------------------------
// Link entre artigos: [[Título]]

export const chaveTitulo = (t: string) => t.trim().toLocaleLowerCase("pt-BR");

export const LinkInterno = Node.create<{ existe: (titulo: string) => boolean }>({
  name: "linkInterno",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { existe: () => true };
  },

  addAttributes() {
    return {
      titulo: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-titulo") ?? el.textContent ?? "",
        renderHTML: (a) => ({ "data-titulo": a.titulo }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "a[data-link-interno]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "a",
      mergeAttributes(HTMLAttributes, {
        "data-link-interno": "",
        class: "link-interno",
        title: "Clique para abrir o artigo",
      }),
      node.attrs.titulo,
    ];
  },

  renderText({ node }) {
    return `[[${node.attrs.titulo}]]`;
  },

  // Artigo que ainda não existe fica apagadinho, como no Obsidian; clicar
  // cria. A lista de títulos muda sem transação, então quem muda avisa com
  // `tr.setMeta("titulos", true)`.
  addProseMirrorPlugins() {
    const existe = this.options.existe;
    return [
      new Plugin({
        key: new PluginKey("linksQuebrados"),
        props: {
          decorations(state) {
            const marcas: Decoration[] = [];
            state.doc.descendants((n, pos) => {
              if (n.type.name === "linkInterno" && !existe(n.attrs.titulo)) {
                marcas.push(Decoration.node(pos, pos + n.nodeSize, { class: "link-quebrado" }));
              }
            });
            return DecorationSet.create(state.doc, marcas);
          },
        },
      }),
    ];
  },

  markdownTokenizer: {
    name: "linkInterno",
    level: "inline",
    start: (src: string) => src.indexOf("[["),
    tokenize(src) {
      const m = /^\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]/.exec(src);
      if (!m) return;
      return { type: "linkInterno", raw: m[0], titulo: m[1].trim() };
    },
  },

  parseMarkdown: (token, h) => h.createNode("linkInterno", { titulo: token.titulo }),

  renderMarkdown: (node) => `[[${node.attrs?.titulo ?? ""}]]`,
});

// ---------------------------------------------------------------------------
// Sugestões: menu "/" e lista do "[["

export type ItemComando = {
  titulo: string;
  descricao: string;
  atalho?: string;
  grupo: string;
  palavras: string;
  icone: React.ComponentType<{ className?: string }>;
  executar: (editor: Editor, range: Range) => void;
};

export const Comandos = Extension.create<{
  itens: (consulta: string) => ItemComando[];
  render: SuggestionOptions<ItemComando>["render"];
}>({
  name: "comandos",
  addOptions() {
    return { itens: () => [], render: undefined };
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<ItemComando, ItemComando>({
        editor: this.editor,
        pluginKey: new PluginKey("comandos"),
        char: "/",
        allow: ({ state, range }) => {
          // Nada de menu dentro de bloco de código.
          const $de = state.doc.resolve(range.from);
          return $de.parent.type.name !== "codeBlock";
        },
        items: ({ query }) => this.options.itens(query),
        command: ({ editor, range, props }) => props.executar(editor, range),
        render: this.options.render,
      }),
    ];
  },
});

export type ItemLink = { titulo: string; novo?: boolean };

export const SugestaoLinks = Extension.create<{
  titulos: () => string[];
  render: SuggestionOptions<ItemLink>["render"];
}>({
  name: "sugestaoLinks",
  addOptions() {
    return { titulos: () => [], render: undefined };
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<ItemLink, ItemLink>({
        editor: this.editor,
        pluginKey: new PluginKey("sugestaoLinks"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        items: ({ query }) => {
          const q = chaveTitulo(query.replace(/\]+$/, ""));
          const achados = this.options
            .titulos()
            .filter((t) => chaveTitulo(t).includes(q))
            .slice(0, 8)
            .map((titulo) => ({ titulo }));
          const exato = achados.some((a) => chaveTitulo(a.titulo) === q);
          return q && !exato ? [...achados, { titulo: query.replace(/\]+$/, "").trim(), novo: true }] : achados;
        },
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: "linkInterno", attrs: { titulo: props.titulo } },
              { type: "text", text: " " },
            ])
            .run();
        },
        render: this.options.render,
      }),
    ];
  },
});
