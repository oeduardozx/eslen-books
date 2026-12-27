# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## O projeto

Eslen Books: biblioteca pessoal de EPUB e PDF, com leitor, estudo com IA, aba de
artigos e tradução de PDF. Roda na máquina do dono, uma pessoa só, sem login.
Tudo em português do Brasil — identificadores, comentários (`///` explicando o
porquê), textos da tela, nomes de migração.

- `DESIGN.md` é a fonte do design, com a lista **"Rejeitado — não repetir"**.
  Leia antes de mexer em tela.

## Comandos

- `npm run dev` — Next 16 (Turbopack), porta 3333, fixa no `package.json` (a
  3000 e a 3001 já são de outros programas desta máquina). No app do Claude,
  suba pelo preview (`.claude/launch.json`, nome `biblioteca`), não pelo Bash. A porta não muda: tema e preferências do
  leitor ficam no localStorage, que é por endereço.
- Atalho "Eslen Books" na área de trabalho: `scripts/atalho/abrir.ps1` sobe o
  dev na 3333 numa janela minimizada (se já não estiver no ar) e abre no Chrome.
  `scripts/atalho/criar.ps1` refaz o atalho e o ícone.
- `npm run lint` e `npx tsc --noEmit` — as checagens. Não há testes
  automatizados; `node scripts/gerar-fixtures.mjs .fixtures` gera um EPUB e um
  PDF válidos para testar à mão.
- Não rode `npm run build` com o dev ligado: os dois dividem a `.next`.
- Mudança no schema, nesta ordem:
  1. `cp dev.db dev.backup-antes-<assunto>.db` (convenção do projeto)
  2. `npx prisma migrate dev --config prisma7.config.ts --name <nome>`
  3. `npx prisma generate --config prisma7.config.ts` — o migrate do Prisma 7
     não gera o cliente, e o `--config` é obrigatório (o arquivo não tem o
     nome padrão).

## Arquitetura

**Telas** (App Router): `/` estante · `/ler/[id]` leitor (`LeitorEpub` com
epub.js, `LeitorPdf` com pdf.js; `comum/` tem o que os dois dividem — gavetas,
parceiro, caderno) · `/estudo/[id]` estudo de um livro (artigos, mapas mentais,
perguntas, flashcards FSRS) · `/artigos` aba Artigos (`ArtigoAvulso`: escrito,
colado ou de vídeo do YouTube — não pertence a livro) · `/traduzir` · `/painel`.
APIs em `app/api/`, Route Handlers validando com zod.

**Dados**: SQLite (`dev.db`) pelo Prisma 7 com o adapter better-sqlite3; o
cliente é gerado em `lib/generated/prisma` e usado por `@/lib/prisma`. SQLite
não tem enum: estados são strings, com os valores documentados no schema.
Arquivos (livros, capas, traduções, filas) ficam em `storage/`, fora de
`public/`, e só saem por rota (`resolveStoredFile` barra caminho que escapa).

**IA sem chave de API.** Tudo passa por `lib/parceiro.ts`, que roda o Claude
Code instalado na máquina (`claude -p`, login do plano Pro) como processo filho:
sem ferramentas, numa pasta temporária vazia (para não carregar este CLAUDE.md),
com as variáveis `CLAUDE*`/`ANTHROPIC*` tiradas do ambiente.
- `perguntar()` é conversa com sessão retomável (`--resume`; o id fica em
  `Book.parceiroSessao` / `ArtigoAvulso.parceiroSessao`). As rotas de conversa
  (`api/livros/[id]/parceiro`, `api/avulsos/[id]/parceiro`) respondem em SSE:
  `{"t"}` por pedaço, `{"fim"}` ou `{"erro"}` no fim.
- `gerar()` é pedido avulso, sem sessão (mapas, perguntas, artigos, tradução).
- Instrução de sistema acima de 8 mil caracteres vai por
  `--system-prompt-file` (a linha de comando do Windows corta em 32 mil).
- O Claude Code instalado (2.1.x) recusa `--effort xhigh`; o código cai para
  `high` sozinho ao ver o erro.

**Trabalho longo, dois esquemas:**
- Estudo do livro (`lib/estudo.ts`): `TarefaEstudo` no banco e uma fila em
  memória, uma por vez, dentro do próprio Next.
- Artigos da IA (`lib/artigos-avulsos.ts` → `scripts/escrever-artigos.mjs`) e
  traduções (`lib/traducoes.ts` → `scripts/traduzir-pdfs.mjs`): o pedido vira
  um JSON em `storage/fila-*`, e um processo Node solto do Next (detached, PID
  no arquivo `trabalhador`) processa e grava direto no SQLite. Sobrevive ao
  `next dev` reiniciar; `marcarInterrompidos`/`marcarInterrompidas` retoma ou
  marca erro no que ficou pela metade.

Os scripts importam `.ts` de `lib/` direto pelo Node (type stripping). Por isso
`parceiro.ts`, `artigos-escrita.ts`, `traducao.ts`, `legibilidade.ts` e
`pdf-traduzido.ts` não podem usar o alias `@/`, importar nada do Next nem usar
TS que não seja só apagável (enum, parameter properties); imports relativos
levam a extensão `.ts`.

**E-book de PDF** (`lib/fluido.ts`, rota `api/livros/[id]/fluido`): o PDF
refeito como EPUB, que abre no leitor de texto — o "livro de Kindle".
`fluido-ler.ts` lê as linhas de cada página com posição, tamanho e estilo
da letra (ou do OCR); `fluido-montar.ts` (puro) junta em parágrafos,
títulos e capítulos; `fluido-epub.ts` grava o EPUB. Roda no Next,
fila em memória como o OCR; o e-book é outro `Book`, com `fluidoDe` = id do
PDF, e "refazer" grava por cima dele. "Corrigir o português" (a única parte
com IA, `fluido-corrigir.ts`) revisa os erros do OCR bloco por bloco antes
de gravar; as correções ficam em `storage/fluido-correcoes/<pdfId>.json`,
pela chave do texto original, e todo refazer seguinte as reaplica.

**Leitor, coisas do Kindle**: `comum/Xray.tsx` (lib/xray.ts, `Book.xray`),
`comum/Vocabulario.tsx` (modelo `Vocabulo`), `epub/useOuvir.ts` (voz pelo
`speechSynthesis`), `comum/Traducao.tsx` (rota `api/traduzir-trecho`). O
e-book marca a página do PDF com `data-pagina` (atributo, não elemento: os
CFIs dos grifos sobrevivem a refazer). Tema escuro do app: classe `dark` no
<html>, ligada antes de pintar por um script no layout; o leitor redeclara
as cores claras em `.leitor-claro`/`.leitor-sepia` e as escuras em
`.leitor-escuro`.

**Professor** (`lib/professor.ts`, rota `api/livros/[id]/professor` em SSE,
tela `app/estudo/[id]/Professor.tsx`): o centro da área de estudo — um chat
que ensina um passo por vez e pede que a pessoa explique com as próprias
palavras. Na primeira conversa, um `gerar()` à parte escreve o "guia" (como
ensinar este livro), que entra nas instruções. O texto da parte estudada
(capítulo do sumário, ou bloco de 20 páginas) vai uma vez por sessão, num
bloco `[[[…]]]`; `Professor.enviados` lembra quais já foram. Modelos
`Professor` (um por livro) e `MensagemProfessor`.

**Ditado** (`app/componentes/useDitado.ts`): reconhecimento de fala do
navegador quando existe e funciona; no Zen/Firefox, o áudio vai para
`api/transcrever`, que passa para `scripts/transcritor.mjs` — Whisper
"small" pelo transformers.js, num processo à parte do Next (aberto e fechado
por `lib/transcrever.ts`), com o modelo em `storage/modelos`.

**PDF**: o pdf.js roda no navegador (leitor; capa e metadados no envio, em
`lib/analisar-pdf.ts`) e no servidor (texto do livro para o estudo, em
`lib/texto-do-livro.ts`). Por isso ele, o tesseract.js (OCR de página
escaneada → `PaginaOcr`) e o `@napi-rs/canvas` estão em `serverExternalPackages`.
O worker do pdf.js e os recursos dele (`wasm/`, `cmaps/`, fontes, perfis de
cor) são copiados para `public/` no `postinstall`; ao trocar a versão do
`pdfjs-dist`, rode `node scripts/copiar-worker-pdf.mjs`. Todo `getDocument`
leva `RECURSOS_PDF` (navegador) ou `recursosPdfServidor()` (Node): sem o
`jbig2.wasm`, página escaneada em JBIG2 sai branca.

**YouTube**: `lib/youtube.ts` pega a legenda sem chave nem biblioteca (chave
pública da página do vídeo + cliente ANDROID da API interna). O artigo sai sem
marcas de tempo, de propósito; a transcrição com os tempos fica em
`ArtigoAvulso.original`.

## Armadilhas

- `turbopackFileSystemCacheForDev: false` no `next.config.ts` é de propósito: o
  cache em disco corrompia quando o servidor caía, e as rotas
  `/api/livros/[id]/…` davam 404. Se voltar: pare o servidor e apague `.next`.
- O `next dev` cresce em memória com as horas (já passou de 3,7 GB), e o Windows
  daqui tem pouca memória virtual. "out of memory" / "Zone Allocation failed" no
  servidor, no eslint ou no Claude filho costuma ser isso: reinicie o servidor.
- O tema do leitor são as variáveis `--l-*`, definidas em `.leitor` (e em
  `.tema-artigo`, para usar fora dele) no `globals.css`; os componentes de
  `app/ler/[id]/comum` dependem delas.
- `allowScriptedContent: true` no epub.js é necessário (sem ele o leitor trava).
- Versões presas: Prisma 7.10 (o `latest` aponta para o 8 rc) e
  `@xmldom/xmldom` 0.8.15 via `overrides` — motivos no README.
