import {
  Brackets,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Pilcrow,
  Quote,
  Table,
} from "lucide-react";
import { DESTAQUES } from "./DestaqueVista";
import type { ItemComando, TipoDestaque } from "./extensoes";

const sem = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/// Tudo que o "/" oferece. A busca olha título e palavras-chave, sem acento.
export function criarComandos({ abrirGrifos }: { abrirGrifos: () => void }) {
  const todos: ItemComando[] = [
    {
      grupo: "Texto",
      titulo: "Texto",
      descricao: "Parágrafo comum",
      palavras: "paragrafo normal p",
      icone: Pilcrow,
      executar: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run(),
    },
    ...([1, 2, 3] as const).map<ItemComando>((nivel) => ({
      grupo: "Texto",
      titulo: `Título ${nivel}`,
      descricao: ["Título principal", "Seção", "Subseção"][nivel - 1],
      atalho: "#".repeat(nivel),
      palavras: `h${nivel} titulo heading secao`,
      icone: [Heading1, Heading2, Heading3][nivel - 1],
      executar: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: nivel }).run(),
    })),
    {
      grupo: "Listas",
      titulo: "Lista",
      descricao: "Tópicos com marcador",
      atalho: "-",
      palavras: "lista bullet topicos marcador ul",
      icone: List,
      executar: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run(),
    },
    {
      grupo: "Listas",
      titulo: "Lista numerada",
      descricao: "Passos em ordem",
      atalho: "1.",
      palavras: "numerada ordenada ol numeros passos",
      icone: ListOrdered,
      executar: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run(),
    },
    {
      grupo: "Listas",
      titulo: "Tarefas",
      descricao: "Caixinhas para marcar",
      atalho: "[ ]",
      palavras: "tarefas todo checklist caixa marcar",
      icone: ListTodo,
      executar: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run(),
    },
    {
      grupo: "Blocos",
      titulo: "Citação",
      descricao: "Trecho do livro",
      atalho: ">",
      palavras: "citacao quote trecho livro aspas",
      icone: Quote,
      executar: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run(),
    },
    ...(Object.keys(DESTAQUES) as TipoDestaque[]).map<ItemComando>((tipo) => ({
      grupo: "Destaques",
      titulo: DESTAQUES[tipo].rotulo,
      descricao:
        {
          nota: "Observação à parte",
          definicao: "O que um conceito quer dizer",
          dica: "Algo útil para lembrar",
          importante: "O que não pode esquecer",
          atencao: "Cuidado, pegadinha",
          exemplo: "Caso concreto",
          pergunta: "Dúvida para investigar",
          resumo: "A ideia em poucas linhas",
        }[tipo],
      palavras: `destaque callout caixa bloco ${tipo}`,
      icone: DESTAQUES[tipo].icone,
      executar: (e, r) => e.chain().focus().deleteRange(r).alternarDestaque(tipo).run(),
    })),
    {
      grupo: "Inserir",
      titulo: "Grifo do livro",
      descricao: "Citar um trecho que você grifou",
      palavras: "grifo citar marcacao highlight livro",
      icone: Highlighter,
      executar: (e, r) => {
        e.chain().focus().deleteRange(r).run();
        abrirGrifos();
      },
    },
    {
      grupo: "Inserir",
      titulo: "Link para artigo",
      descricao: "Liga a outro artigo deste livro",
      atalho: "[[",
      palavras: "link artigo wikilink ligar conectar",
      icone: Brackets,
      executar: (e, r) => e.chain().focus().deleteRange(r).insertContent("[[").run(),
    },
    {
      grupo: "Inserir",
      titulo: "Tabela",
      descricao: "Linhas e colunas",
      palavras: "tabela table colunas linhas grade",
      icone: Table,
      executar: (e, r) =>
        e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      grupo: "Inserir",
      titulo: "Código",
      descricao: "Bloco de código",
      atalho: "```",
      palavras: "codigo code bloco programacao",
      icone: Code,
      executar: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run(),
    },
    {
      grupo: "Inserir",
      titulo: "Divisor",
      descricao: "Linha separando partes",
      atalho: "---",
      palavras: "divisor linha separador hr",
      icone: Minus,
      executar: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run(),
    },
  ];

  return (consulta: string) => {
    const q = sem(consulta.trim());
    if (!q) return todos;
    return todos.filter((c) => sem(`${c.titulo} ${c.palavras}`).includes(q));
  };
}
