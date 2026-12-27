# Eslen Books — design

## Por que a ferramenta existe

Três dores, nas palavras do dono:

1. Lia muito PDF no computador e **perdia onde tinha parado**.
2. Não achava ferramenta para **estudar** o livro — marcação, nota, grifo.
3. Queria a **sensação de progresso**: olhar a estante de casa e pensar "olha o
   tanto de livro que eu já li".

O design existe para servir essas três, nessa ordem. Se uma decisão visual não
ajuda nenhuma delas, ela está sobrando.

---

## A identidade: o caderno

**A biblioteca é um caderno de leitura.** Folha com pauta azul e margem
vermelha, caneta azul, recortes presos com fita. Veio depois de mais de
setenta opções recusadas; foi a primeira aprovada, e ela casa com o propósito
do app — ler, marcar e anotar é o que se faz num caderno.

**Duas vozes, com uma regra fixa:**

- **Letra de forma** (Plus Jakarta Sans) é o app falando: títulos, dados,
  botões — tudo que precisa ser lido com precisão.
- **Letra à mão** (Caveat) é você falando: anotação, "parei na pág. 84 →",
  "lido! ✓", "meus livros ↓". Nunca carrega um número sozinha: quando a
  anotação diz a página, a linha de forma logo abaixo repete o valor exato.
  Corpo mínimo de 18px — abaixo disso a Caveat vira rabisco.

Na grade, a letra à mão aparece num único momento: quando o livro é
terminado. Comemoração se escreve, não se imprime.

**Os detalhes de caderno**, cada um com uma função:

- Pauta azul-clara a cada 28px, rolando com o conteúdo como papel de verdade.
- Margem vermelha a 18px da borda esquerda da coluna; o conteúdo começa
  depois dela. Na faixa antes da margem, furos de fichário a cada 240px
  (`.margem`).
- Contorno a lápis (`.contorno-mao`) em volta do livro ou artigo escolhido:
  traço fino colado no item e um segundo mais claro, meio fora de registro.
  Escolhido entre quatro (marca-texto, fita marcador, fita adesiva, lápis);
  a caneta grossa e torta de antes pesava.
- Sublinhado à mão (`.sublinhado-mao`) na seção ativa do menu.
- Marca-texto azul (`.marca-texto`) no filtro ativo.
- Divisores em linha ondulada, traçada à mão (`.onda-baixo`, `.onda-cima`),
  no lugar de fio reto.
- O painel é uma ficha pautada (`.ficha`): cabeçalho "ficha nº 003" em
  vermelho acima do fio da ficha. O número é a ordem de chegada no acervo
  inteiro, então não muda com o filtro.
- Fita adesiva (`.fita`) prendendo a capa do livro em foco no painel, que fica
  levemente torta.
- Onde você parou vai num post-it azul (`.post-it`) colado na ficha. A barra
  de progresso fica só na grade; no post-it o número está por extenso.
- Borda tracejada separando o painel, como folha destacável.

**O app fala como você.** "Continuar daqui", "Bora começar", "Procurar um
livro…", "sua estante tá vazia". Casual era pedido explícito, e casual está
tanto no texto quanto no visual.

O marcador de página (a fita do logo) continua sendo a marca, agora em caneta
azul.

---

## As regras

**Tudo do mesmo tamanho.** Sem número gigante, sem bloco de destaque, sem
cartão maior que o outro. Quatro tamanhos de texto no total, com três pontos
de diferença entre eles. A grade de capas é que carrega a página.

**Nem SaaS nem antigo.** Nada de painel de empresa, nada de madeira,
ornamento ou sépia. Casual e de caderno.

**A capa é o design.** A cor da tela vem das capas. Todas com a mesma
proporção 2/3 e `object-fit: cover`, então a grade é regular mesmo com capa
feia, capa boa e PDF sem capa lado a lado.

**Filtrar não mexe no que está acima.** O cabeçalho tem altura fixa: nome da
página e o botão de mais. Filtrar troca só a grade. Nenhum bloco some e
empurra o resto para cima.

**As linhas do cartão batem entre si, e colam na capa.** Título e autor ocupam
uma linha cada, com reticências quando não cabe; o nome inteiro fica no
atributo `title`. Reservar duas linhas para o título também alinhava as
barras, mas abria um buraco embaixo de todo nome curto e afastava a
informação da capa. Cortar resolve os dois de uma vez. O autor tem altura
fixa de `1.4em` para o cartão sem autor não subir sozinho.

**Posição em páginas, não em porcentagem.** "2 de 216 págs" é como se sabe
onde se está num livro de papel. PDF tem o número da página guardado; EPUB
guarda um CFI, então ali a página é estimada pela porcentagem — e se o livro
não tiver contagem de páginas, cai de volta para "38% lido".

**Toda página entra com uma animação.** Subida curta de 8px e desvanecer, em
280ms. No App Router trocar de rota desmonta o `<main>` antigo e monta outro,
então a animação roda sozinha a cada navegação. Ela vai no conteúdo, não no
`<main>` de altura cheia: a margem e os furos são o papel e ficam parados, e
deslocar um contêiner da altura da tela fazia a barra de rolagem piscar. O
espaço da barra fica sempre reservado (`scrollbar-gutter: stable`), senão ir
de uma página que rola para uma que cabe na tela alarga tudo 17px no
Windows. Capas entram com desvanecer quando terminam de carregar.

**Controle discreto.** Adicionar livro é raro; ler é o que se faz sempre. Por
isso o "adicionar" é um `+` de 32px, e as ações do livro moram no painel da
direita, não na grade.

---

## Tokens

### Cor

Papel, tinta e uma caneta. O azul é o único acento e significa sempre a
mesma coisa: ação, progresso, foco. O verde é só para "lido". Todos os pares
medidos contra WCAG 2.2 AA.

| Token | Valor | Uso | Contraste |
|---|---|---|---|
| `--papel` | `#fbfbf8` | A folha | — |
| `--papel-cartao` | `#ffffff` | Barra do topo, painel, ficha | — |
| `--barra` | `#f1f3f8` | Fundo de hover | — |
| `--pauta` | `#e6ebf4` | Linha do caderno | decorativa |
| `--margem` | `#f0b4b4` | Margem vermelha | decorativa |
| `--margem-tinta` | `#c2413a` | Cabeçalho da ficha, à mão | 5,11:1 |
| `--furo` / `--furo-borda` | `#e4e7ee` / `#cdd2dc` | Furos de fichário | decorativa |
| `--post-it` | `#dfe9ff` | Post-it do "parei aqui" | azul 4,88:1 · tinta-2 5,02:1 · verde 4,94:1 |
| `--tinta` | `#1f2430` | Texto principal | 14,97:1 |
| `--tinta-2` | `#5b6272` | Autor, metadado, inativo | 5,90:1 |
| `--tinta-3` | `#9aa0ad` | **Só desabilitado** | < 4,5:1 |
| `--fio` | `#e3e7ef` | Fio decorativo | isento |
| `--fio-forte` | `#8d94a3` | Contorno de controle | 3,04:1 |
| `--acento` | `#2d5bd1` | Caneta azul: ação, progresso, foco, letra à mão | 5,74:1 |
| `--verde` | `#287042` | "lido!" (escurecido para passar no post-it) | 5,81:1 |
| `--perigo` | `#c2413a` | Remover, erro | 4,93:1 |

Branco sobre o azul dá 5,95:1. As quatro canetas de grifo continuam vivendo
dentro do livro: `#ffe27a` · `#b8d99b` · `#a8cfe8` · `#f0b8c8`.

### Tipografia

| Classe | Fonte / tamanho | Uso |
|---|---|---|
| `.t-pagina` | Plus Jakarta 22 / 800 | A marca e títulos de página |
| `.t-livro` | Plus Jakarta 14 / 600 | Título do livro |
| `.t-corpo` | Plus Jakarta 14 / 400 | Texto |
| `.t-meta` | Plus Jakarta 12 / 400, tabular | Autor, páginas, datas |
| `.t-mao` | Caveat 20+ / 700, azul, -1,2° | Anotações — ver a regra acima |

### Forma

Capa com canto de 6px — o arredondado é o que deixa casual, sem virar ícone
de app. Botão de ação em pílula. A capa segue sendo o único objeto com
sombra, com o fio de lombada à esquerda e o anel de 1px.

---

## Estrutura da tela

**A mesa.** Barra no topo, grade de capas à esquerda, o livro em foco aberto
à direita.

```
┌──────────────────────────────────────────────────────────────────┐
│ ▮ Eslen   Biblioteca  Painel               [buscar título…]   +  │
│   BOOKS                                                          │
├───────────────────────────────────────────────┬──────────────────┤
│ Todos 24  Lendo 3  Lidos 15  Favoritos 4  [▾]│  ┌──────┐        │
│ ───────────────────────────────────────────── │  │ capa │        │
│ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐           │  └──────┘        │
│ │ ▣ │ │   │ │   │ │   │ │   │ │   │           │  Título          │
│ └───┘ └───┘ └───┘ └───┘ └───┘ └───┘           │  Autor           │
│ título  título  título                        │  ▬▬▬░░░░         │
│ ▬▬░░░   ▬░░░░   ░░░░░                         │  Página 84 de 216│
│ 84 de 216 págs                                │  [Retomar leitura]│
│                                               │  12 grifos 3 notas│
│                                               │  ☆ [Lendo▾] Editar│
└───────────────────────────────────────────────┴──────────────────┘
```

Por que essa estrutura: em cerca de cinquenta rodadas de pele, o esqueleto
nunca tinha mudado — sempre barra lateral + título + abas + grade. Quando a
comparação isolou só a estrutura, mantendo paleta e logo, foi esta que ficou.

- **A barra lateral sumiu.** Com o painel do livro fixo na direita, uma barra
  também na esquerda espremeria a grade entre duas colunas. A navegação subiu
  para o topo, junto com a busca e o `+`.
- **Clicar escolhe, não abre.** Um clique numa capa põe o livro no painel;
  clique duplo abre no leitor; o botão do painel também abre. Em tela abaixo
  de `lg` o painel não cabe, e ali um clique abre direto.
- **O painel começa no livro certo.** Seja qual for a ordem da grade, o
  painel abre no último livro lido — então o "Continuar daqui" já está na
  tela ao entrar. É o problema "perdia onde tinha parado" resolvido sem bloco
  gigante.
- **Minha ordem.** A ordem padrão é a do usuário: as capas se arrastam para
  a frente ou para trás (ou Alt + ← → com o teclado), com um risco azul onde
  vão cair. A posição é fracionária — cair entre dois é a média deles —,
  então mover um livro não renumera os outros. Livro novo entra no fim. Com
  filtro, busca ou outra ordenação, não se arrasta: "pôr antes deste" não
  quer dizer nada numa lista parcial.
- **Categorias são prateleiras, não filtros.** O usuário cria as suas ("+ nova
  categoria", no fim da biblioteca, ou no "Editar"). Os livros sem categoria
  ficam no topo, sem título; cada categoria vira uma seção embaixo, com título
  pequeno à mão, a contagem e a linha ondulada. Arrastar uma capa para uma
  seção muda a categoria. O menu da seção renomeia, sobe, desce e apaga —
  apagar devolve os livros ao topo. Cada livro fica em uma categoria só.
- **As ações moram no painel.** Favoritar, situação, editar e remover saíram
  do passar do mouse sobre a capa. A grade fica só com capa, título e
  progresso, e as ações ficam sempre no mesmo canto.
- **O painel é fixo e rola sozinho**, abaixo da barra do topo: numa biblioteca
  longa o livro em foco não some quando a grade rola.
- **O rótulo do botão diz o que vai acontecer:** "Retomar leitura",
  "Começar a ler" ou "Ler de novo".

Os filtros de situação são quatro, cada um com a contagem ao lado: "Todos",
"Lendo", "Lidos" e "Favoritos". Só "Todos" e "Concluído" chegou a ficar,
mas duas abas viravam um liga/desliga sem sentido; com o número, a barra diz
quanto você já leu antes de clicar. As contagens respeitam a busca. "Lendo"
é o que a grade mostra como começado e não terminado, mais o que foi marcado
à mão como "Lendo". "Não lido" continua fora: é o que sobra.

**Ficha do livro.** "Editar" abre uma ficha com capa (trocar, remover e, em
PDF, "Usar a primeira página"), título, autor, editora, publicação, ISBN,
idioma, avaliação, total de páginas, página atual (PDF) ou progresso em %
(EPUB, cuja posição é um CFI sem equivalente em página), etiquetas e
descrição. Corrigir a página na ficha não conta como dia de leitura.

---

## Rejeitado — não repetir

- **Revisão espaçada de grifos** (cartões diários no estilo Readwise, com
  "esqueci / lembrei / fácil"): feita e retirada a pedido — "não gostei desse
  revisar". Estudo vai por outro caminho (artigos, mapas, perguntas). Depois
  o dono pediu flashcards estilo Anki — mas dentro do estudo de cada livro,
  com cartões feitos pela IA, não os grifos soltos de todos os livros.

- Amarelo de marca sobre branco puro
- Barra lateral em tom que destoa do fundo
- Tema "grife" / luxo
- Tema "biblioteca antiga" com madeira e sépia
- Ilustrações e desenhos à mão
- O grifo aplicado em tudo em vez de só no nome
- Barra de filtros com 9 controles em 2 linhas
- Botões de filtro em pílula cheia — cara de painel corporativo
- Bloco de estatísticas no pé da barra lateral
- O design system da Miro
- Direção "estúdio": cinza claro, roxo, cantos macios — cara de SaaS
- Direção escura com lombadas, tombo e ex-líbris: fundo preto e estante em
  vez de grade
- Capa ou cartão que sobe (ou gira) ao passar o mouse — "fico agoniado com
  toda hora subindo". Passar o mouse só escurece a borda; nada se mexe
- Vídeo embutido, miniatura e "▶ 12:34" nos artigos de vídeo: o artigo tem
  de se ler sozinho, sem ficar lembrando que veio de um vídeo
- Bloco grande de "retomar a leitura" no topo — volumoso, e sumir ao filtrar
- Aprender como trilha (sondagem, mapa de conceitos, plano em diagrama,
  recursos), nas duas versões — formulário e chat. "Eu realmente não gostei":
  o que funciona é o professor que ensina e corrige a explicação dela
- Barra do leitor com dez ícones sem nome — "para mim não significa nada"
  fazia a página pular
- "003 volumes" em corpo gigante no lugar do nome da página
- Linha de contagem ("3 livros · 2 em andamento") embaixo do título — a
  contagem já está na barra lateral
- Menu de ordenação sobreposto ao gatilho: o padrão do Base UI alinha o item
  escolhido em cima do botão, alarga o menu e desliga a animação, e o
  resultado parece um segundo componente. Tem que abrir embaixo, com a
  largura do gatilho e a mesma tipografia

---

## O painel

Uma página do caderno com o que você já leu, feita só com o que o banco já
guarda. Cada bloco é uma folha solta de borda tracejada, com título à mão:

- **A meta na estante.** Cada livro terminado no ano é uma lombada com a cor
  média da capa (puxada para tom de lombada; sem capa, a cor do hash da capa
  gerada). Livro mais grosso, lombada mais larga e mais alta. O que falta
  são vagas pontilhadas, e a estante ganha andares se não couber. A meta se
  edita clicando no número.
- **O calendário do mês.** Dia com leitura circulado de caneta; dia com meia
  hora ou mais ganha fundo azul-claro; hoje, cheio se já leu, pontilhado se
  não. Embaixo, o tempo lido no mês e a sequência escrita à mão.
- **Terminados por mês.** Tijolinhos empilhados, um por livro, na cor da
  lombada.
- **O último grifo**, com o marca-texto por cima, mais o total de grifos e
  notas e o livro mais grifado.
- **O que você lê.** As etiquetas do que foi lido ou começado, em passadas
  de marca-texto.

"Páginas lidas" é estimativa: livro terminado conta inteiro, o resto pela
porcentagem. "De leitura" é medido no leitor: conta só com a aba à vista e
atividade no último minuto e meio. Gráficos, calendário e tijolinhos têm um
resumo em texto para leitor de tela.

---

## O leitor

Referências pedidas: Kindle e o leitor de PDF do Firefox/Zen. A página do
livro é o centro; em volta, o mínimo.

**A mesa.** Fundo cinza-azulado em volta da página, que flutua com sombra.
Uma barra fina em cima (voltar, título e capítulo, ferramentas em ícone) e
uma pílula embaixo (anterior, "12 de 216 · 14 min no capítulo", próxima).
Os três temas — claro, sépia, escuro — trocam as variáveis `--l-*` de uma
vez: barras, gavetas e menus acompanham. No PDF, sépia amarela o papel e o
escuro inverte a página (girando o matiz de volta, para as fotos não virarem
negativo).

**Modo foco.** As barras somem 2 s depois de você parar de mexer e voltam
quando o mouse chega à borda de cima ou de baixo. Com menu, gaveta ou
desenho aberto, ficam. O alfinete no fim da barra as fixa (o mesmo que
desligar no "Aa").

**Tamanho da página.** Rolando, a página se ajusta à largura, mas com teto
de 125% do tamanho real, como no Firefox. Numa tela larga ela fica
centralizada com folga dos lados — e abrir uma gaveta ocupa a folga sem
mudar o tamanho da página.

**Zoom.** Ctrl +, Ctrl −, Ctrl 0 e Ctrl + roda dão zoom no PDF — não no
navegador —, com os degraus do Firefox, mantendo no meio da tela o ponto que
estava lá. Cada livro lembra o seu. No EPUB, os mesmos atalhos mudam a letra.
A página muda de tamanho na hora (o desenho antigo estica) e fica nítida
quando o novo chega, desenhado fora da tela.

**Página em branco, nunca mais parada.** O PDF desenha primeiro a página da
tela, depois as vizinhas, e não redesenha o que já está pronto. Quando o
desenho falha (canvas sem memória — o computador vive no limite) ou trava
(janela escondida), a página ficava branca sem aviso. Agora um vigia confere
a cada 3 s e ao voltar para a janela: página à vista e em branco é desenhada
de novo, e, se falhar, uma pílula avisa com "Tentar de novo".

**Grifar.** Selecionar texto abre uma bolha escura em cima da seleção: as
quatro canetas, nota, dicionário (se for uma palavra só), perguntar ao
parceiro, copiar. Clicar num grifo abre a mesma bolha, com trocar de cor e
apagar. No PDF o grifo é guardado em retângulos proporcionais à página, e
por isso vale em qualquer zoom.

**Nota.** Um post-it azul com letra à mão. No PDF, quem tem nota ganha um
post-it preso na borda direita da página, na altura do grifo.

**Desenhar (PDF).** Canetas preta, azul e vermelha em três espessuras,
marca-texto livre (reto, como régua), texto solto à mão, borracha que apaga
o traço tocado, desfazer (Ctrl+Z) e limpar a página. Salva sozinho, por
página.

**Navegar.** Gaveta da esquerda com sumário, miniaturas das páginas (com
marquinha onde há grifo, nota ou desenho) e marcadores; o ícone de marcador
da barra marca e desmarca a página. Busca que ignora acento e maiúscula e
pinta todas as ocorrências de laranja. A barra de progresso embaixo também
folheia: arrastar mostra para onde vai, soltar leva, e um "voltar pra pág. 8"
aparece para desfazer o salto — vale para qualquer salto (sumário, busca,
miniatura, caderno). PDF lê rolando, uma página ou duas lado a lado, com mão
para arrastar quando o zoom é alto.

**Caderno do livro.** Gaveta da direita com todos os grifos na ordem do
livro, filtro por cor e "com nota", nota editável ali mesmo e exportação em
Markdown.

**Dicionário.** Definição do Wikcionário na língua do livro, sem sair da
página; para o sentido na frase, "Sentido nesta frase" passa ao parceiro.

**Tempo.** A velocidade de leitura sai das páginas vencidas uma a uma
(saltos e folheadas não contam) e vira "14 min no capítulo".

## O parceiro de leitura

Uma conversa com o Claude sobre o livro, na gaveta da direita. Cada pergunta
leva onde você está, o texto da página e, vindo da bolha, o trecho
selecionado. No PDF escaneado — página sem texto que dê para extrair — vai
uma foto da página (até 1600px, JPEG), e o Claude lê pela imagem; a câmera
ao lado do campo liga a foto à mão para texto embaralhado, tabela ou figura. Responde casual e curto, cita o texto e não conta o que vem
depois.

Não usa chave de API: chama o Claude Code instalado no computador, no modo
sem tela, com o login da assinatura Pro — no Sonnet (`claude-sonnet-5`), com
esforço extra (`xhigh`), escolha do usuário. Se houver mais de um Claude
Code instalado, usa o mais novo; se ele não conhecer o esforço extra, cai
para "high". Roda sem nenhuma ferramenta (só
conversa), numa pasta vazia fora do projeto e com o ambiente limpo de
variáveis `CLAUDE*`/`ANTHROPIC*`. A conversa de cada livro continua de onde
parou; "Nova conversa" recomeça. Se o login do Claude Code vencer, o aviso
diz para rodar `claude auth login`. Vale para uso pessoal; um produto para
outras pessoas teria de usar a API.

## O estudo

Cada livro tem o seu caderno de estudo em `/estudo/[id]`, aberto pelo botão
"Estudar" da ficha ou pelo ícone de capelo na barra do leitor. Quatro abas,
com contagem: Artigos, Mapas mentais, Perguntas, Flashcards (esta com um
selo azul do que é pra revisar hoje). Nada é compartilhado entre
livros — cada livro é diferente.

- **Artigos**: cartões na aba; cada um abre numa página própria
  (`/estudo/[id]/artigos/[artigoId]`), como nota no Obsidian — artigos do
  livro à esquerda, sumário e grifos à direita, folha de caderno no meio com
  o nível de cada título (H1, H2…) escrito na margem vermelha. Escreve-se já
  formatado (TipTap): atalhos de Markdown (`## `, `- `, `> `, `[ ] `,
  `**`, `==`), barra fixa de formatação, menu na seleção, "/" para
  comandos, destaques (nota, definição, dica, importante, atenção, exemplo,
  pergunta, resumo), marca-texto nas quatro cores do leitor, tabelas, e
  `[[título]]` para ligar artigos — link para artigo que não existe fica
  tracejado e clicar cria. "Citar" num grifo insere a citação com link
  "p. N", que abre o leitor na página com "voltar" para onde você estava.
  Fica guardado em Markdown (destaque como `> [!tipo]`, cor não amarela como
  `<mark data-cor>`), salvo sozinho; Ctrl+S salva na hora. A IA pode
  escrever um rascunho para você reescrever.
- **Mapas mentais**: a IA monta como um professor montaria para a aula —
  organizado por conceito e pela lógica da matéria, cada tópico com rótulo
  em negrito e explicação, exemplos e causa → consequência; sem página e
  sem frase copiada do livro. O markmap desenha, uma cor por ramo. Abre só
  com os ramos principais (com três níveis abertos o mapa cabia na tela
  minúsculo, ilegível); "1 2 3 tudo" abre até o nível. A roda move o mapa,
  como no Figma, e Ctrl + roda dá zoom — a roda dando zoom era o que mais
  atrapalhava. Clicar no texto do tópico abre o ramo (não só a bolinha) e o
  mapa desliza até os filhos; clique duplo centraliza. Busca que abre o
  caminho até o tópico, tela cheia (F), + − 0. Dá para ver como tópicos e
  baixar a imagem.
- **Perguntas**: 5 de múltipla escolha (resposta na hora, com explicação num
  post-it) e 3 abertas, corrigidas pela IA como certo, quase ou errado.
- **Flashcards**, revisados como no Anki de hoje. O agendamento é o FSRS-6
  (padrão do Anki desde a 25.07), pela biblioteca oficial `ts-fsrs`, com os
  padrões do Anki: lembrar 90%, passos de 1 e 10 min (10 min ao errar),
  intervalo máximo de 100 anos, sorteio nos intervalos longos, 20 novos e
  200 revisões por dia, o dia virando às 4h. A IA escreve os cartões pelas
  regras de Matuschak e Wozniak — uma ideia por cartão, resposta curta,
  sem listas, entendimento antes de decoreba, no máximo 1 a 2 por página —
  em dois tipos: pergunta e resposta, e lacuna (`{{trecho}}` que some).
  Também se escreve à mão. A revisão cobre a tela como folha pautada, com o
  cartão numa ficha no meio: espaço mostra a resposta, 1–4 respondem
  (Errei, Difícil, Bom, Fácil, cada botão com quando o cartão volta),
  Ctrl+Z desfaz, E edita ali mesmo. Contagem de novos, aprendendo e
  revisão nas cores do Anki (azul, vermelho, verde). Cartão errado 8 vezes
  ganha o aviso de reescrever. Cada resposta fica guardada (para desfazer e,
  um dia, ajustar os parâmetros ao jeito de lembrar do dono).

Toda geração escolhe a fonte: livro inteiro, um capítulo (do sumário do
PDF ou do EPUB), um intervalo de páginas (PDF) ou só os seus grifos. Usa só
o texto do livro, pelo mesmo Claude Code do parceiro. Os pedidos entram
numa fila, um por vez, e a página acompanha até ficar pronto; livro
inteiro leva minutos e gasta mais do limite do Pro. Páginas escaneadas
(até 20) vão como foto.

---

## Os artigos

A aba entre Biblioteca e Painel: o que se lê fora dos livros. Três jeitos de
começar, no `+` da barra (ou colando na página, fora de um campo): link de
vídeo do YouTube, texto colado, folha em branco.

- **A mesa, de novo.** Grade à esquerda, ficha à direita; clicar escolhe,
  clique duplo abre, e a ficha começa no último artigo aberto. A grade é
  mural do Pinterest: colunas de cartões de alturas diferentes, cada cartão
  indo para a coluna mais curta, então a ordem continua lida da esquerda
  para a direita. A ordem é a que o dono monta arrastando, como as capas
  (metade esquerda do cartão: cai antes; direita: depois; Alt + ← → pelo
  teclado); artigo novo entra no topo. Arrastando, as abas de categoria
  ficam tracejadas: soltar numa delas muda a categoria do artigo.
- **O cartão é um recorte.** A frase que a IA grifou como a mais importante,
  em marca-texto amarelo, e o começo do texto. Em cima, a categoria em
  vermelho e de onde veio. Lido ganha "lido ✓" à mão. Artigo de vídeo é
  igual: sem miniatura — pedido do dono, e fica mais bonito assim.
- **A ficha** tem o recorte preso com fita (o grifo, ou o começo do texto), o
  post-it com onde parou ("parei no meio →" e, embaixo, "42% lido · faltam
  uns 5 min"), a categoria (dá para criar ali) e as ações.
- **Categorias aqui são abas**, com contagem — diferente da estante, onde
  são prateleiras: artigo se procura por assunto. A IA escolhe uma das que
  existem, ou cria uma curta; dá para trocar depois.
- **Ler é como no Kindle.** A folha no meio, larga (54rem), com letra de 18px (o "A A" muda),
  o fio azul no pé da barra dizendo quanto já leu, o sumário ao lado em tela
  larga. Volta sozinho para onde parou, com um "Ir pro começo"; chegar ao
  fim marca como lido. Só conta como leitura depois de a pessoa mexer (roda,
  teclado, toque): rolagem do navegador ao recarregar não vale.
- **Artigo de vídeo se lê como texto próprio.** Nada de vídeo embutido,
  miniatura ou "▶ 12:34" na página; o link do vídeo fica só no menu `⋯`.
- **Editar** é o mesmo editor dos artigos de estudo, na mesma folha.

**A IA** escreve o artigo inteiro — não é resumo: tira os vícios da fala e a
sujeira da cópia, organiza em seções com títulos que dizem a ideia, abre com
um "Em poucas palavras", grifa uma frase por seção e traduz para o português
o que vier em outra língua ("traduzido do inglês" aparece no cabeçalho). A
artigo de vídeo explica o assunto como texto escrito — nunca "neste vídeo",
"o apresentador diz", minutos ou plateia —, com tudo o que tem substância e
sem a conversa fiada; o tamanho vem do conteúdo, não da duração. A
legenda do vídeo vem direto do YouTube, sem chave nem programa instalado;
vídeo sem legenda nenhuma não dá. Enquanto escreve, a página mostra o texto
chegando, com o cursor piscando.

Quem escreve é um processo solto do servidor (`scripts/escrever-artigos.mjs`),
um artigo por vez: o `next dev` se reinicia sozinho quando a memória passa
de 80% do limite, e um vídeo longo leva minutos. O original (texto ou
transcrição) fica guardado, para "Ver a transcrição" e "Refazer".

## Traduzir

Aba ao lado de Artigos (`/traduzir`): solta um PDF em inglês — na área
tracejada ou em qualquer canto da página, vários de uma vez — e a IA devolve
outro PDF, em português. Cada tradução vira uma linha com a folhinha "EN"
(que vira "PT" quando fica pronta), a barra de páginas traduzidas, "Abrir",
baixar e apagar. O nome do original abre o original.

O PDF novo é texto rediagramado, não cópia do layout: A4, Liberation Sans,
títulos, listas, citações e tabelas reconstruídos pela IA; figuras ficam só
com a legenda. No alto, "traduzido por IA de …"; no pé, título e página.

Quem traduz é outro processo solto (`scripts/traduzir-pdfs.mjs`), como o dos
artigos, com o mesmo Claude Code do parceiro no esforço médio — tradução
não precisa pensar tanto, e vai em muitos pedaços. O PDF vai em pedaços de
~9 mil caracteres, dois ao mesmo tempo; cabeçalho e rodapé repetidos saem
no código antes (a IA sozinha deixava passar e cortava a frase que
atravessa a página). Página sem texto extraível vai como foto. Cada pedaço
pronto fica em disco: "Tentar de novo" continua de onde parou.

## O e-book

Pedido: "o PDF virar livro de Kindle" — texto que se ajusta à tela, com
letra, tamanho e fundo do jeito da pessoa, em vez da página fixa do PDF.

Na ficha de um PDF, abaixo de "Estudar": **Transformar em e-book** (com a
linha "letra, tamanho e fundo do seu jeito, como no Kindle"). Leva uns
segundos; enquanto faz, o botão mostra o andamento — e, se o PDF é
escaneado, "Lendo as páginas escaneadas… 12 de 52" antes (o OCR vem
primeiro). Pronto, vira **Abrir o e-book**, com "refazer" embaixo. O e-book
entra na estante logo depois do PDF, com a mesma capa e categoria; na grade,
a linha de baixo diz "e-book · …", e na ficha dele "e-book feito do PDF ·
abrir o PDF". O PDF continua lá, com os grifos dele.

Por dentro é um EPUB (`lib/fluido-*.ts`): o texto do PDF refeito em
parágrafos, títulos e capítulos, sem cabeçalho, rodapé, número de página,
sumário impresso nem hifenização de fim de linha. Sem IA — o texto é o do
autor, letra por letra, e sai em segundos. Os capítulos vêm do sumário do
PDF; sem ele, dos títulos ("Capítulo 3", "IV", letra maior). Notas de
rodapé vão para o fim do capítulo; figuras entram recortadas da página.
Desenho de livro: recuo de parágrafo, justificado, título de capítulo
centrado, a capa como primeira página.

**O "Aa" do EPUB** ganhou o que o Kindle tem: letra (Original, Georgia,
Palatino, Sem serifa — cada botão escrito na própria letra), entrelinha e
margem em três degraus (ícones), justificado ou à esquerda. A margem é a
largura máxima da coluna de texto: numa tela larga, linha comprida cansa.
Vale para todo EPUB.

**Rolar no EPUB.** Em páginas, a roda do mouse (e o deslize de dois dedos)
vira a página — um gesto, uma página, mesmo com a inércia do touchpad — e
↓/PageDown também. "Como ler" ganhou **Rolando**: o texto corre para baixo,
um capítulo emendado no outro, como uma página da web.

## O que veio do Kindle

Pedido: "todas as funcionalidades que existem no Kindle", mais a versão de
celular e a escura.

**No leitor (EPUB e, onde cabe, PDF):**
- **Rodapé que troca**: um toque na pílula de baixo alterna tempo que falta
  no capítulo, tempo que falta no livro, página do capítulo e — no e-book
  feito de PDF — a página do livro impresso ("pág. 45 de 216"). A escolha
  fica guardada.
- **Negrito** no "Aa" (Normal, Médio, Forte): engrossa o traço de qualquer
  letra.
- **Ouvir** (fone na barra): lê em voz alta com as vozes do sistema, frase
  por frase, pintando a frase da vez e virando a página sozinho; pausar,
  parar, velocidade (um toque passa para a seguinte) e a voz. Só no EPUB.
- **Palavras** (o Vocabulário): toda palavra aberta no dicionário fica na aba
  "Palavras" da gaveta, com o sentido e a frase do livro; "virar cartão"
  manda para os flashcards do estudo.
- **X-Ray** (aba da gaveta): pessoas, lugares e termos do livro, feito uma
  vez pela IA e guardado; "ver no livro" abre a busca com as passagens.
- **Traduzir** na bolha da seleção: a IA traduz o trecho para o português
  (ou para o inglês, se já estiver em português), num cartão ao lado.
- **Ver no PDF original** (e-book feito de PDF): abre o PDF na mesma página.

**Celular.** A estante ganha a barra de seções embaixo, ao alcance do
polegar, capas em duas colunas e um "⋯" em cada capa que sobe a ficha do
livro por baixo. No leitor: a barra fica com sumário, ouvir e "Aa", o resto
num "⋯"; gavetas em tela cheia; o "Aa" sobe do pé. Deslizar para o lado
vira a página; um toque mostra e esconde as barras. Tocar na borda para
virar foi tirado: virava sem querer, segurando o celular. Pela rede de casa: http://192.168.x.x:3000.

**Escuro.** O caderno à noite: papel grafite, pauta quase sumida, margem
vermelha baixa, tinta clara, marca-texto escurecido com letra clara. Liga
sozinho com o tema escuro do sistema; a lua no topo fixa a escolha e leva o
leitor junto. O leitor continua com tema próprio (claro, sépia, escuro).

## A área de estudo

"Ficou um playground": muita ferramenta junta, e ícone que não diz nada.
Agora o centro é **a conversa com o professor**; artigos, mapas mentais,
perguntas e flashcards ficam recolhidos atrás de "Ferramentas" (com o número
de flashcards do dia no botão).

- O professor ensina um passo por vez e pede que a pessoa **explique com as
  próprias palavras** — é como ela gosta de aprender —, corrigindo o que
  faltou. Atalhos: "Me ensina o próximo ponto", "Quero explicar com minhas
  palavras", "Me faz uma pergunta".
- Cada livro tem seu jeito de ensinar ("como vou te ensinar", recolhido):
  lógica é técnica e exercício; o Nice Guy é aplicar na própria vida.
- "Estudando [capítulo]" começa onde ela parou de ler.
- Microfone na caixa de texto: ditar a explicação em vez de escrever.

## A barra do leitor

À mostra só o que se usa: Estudar, Parceiro e, no e-book, a Aparência (o
"T"). O resto — sumário, busca, marcador, desenhar, caderno, ler como
e-book, aparência do PDF, fixar as barras — vai para o "⋯", **com o nome
escrito** em cada item.

---

## Em aberto

- **Grifo que atravessa duas páginas do PDF** fica só na primeira.
- **Sem repositório git.** Depois de tantas rodadas de design, poder comparar
  e voltar atrás em segundos vale mais que qualquer token.
