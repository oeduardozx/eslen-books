# Eslen Books

Uma biblioteca pessoal de EPUB e PDF que roda no seu computador: leitor com
grifos e notas, estudo dos livros com IA e um painel do que você já leu.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/estante-escura.webp">
  <img src="docs/imagens/estante.webp" alt="A estante: capas dos livros em grade e, à direita, a ficha do livro aberto, com a página em que a leitura parou">
</picture>

<sub>As telas usam uma biblioteca de exemplo, com clássicos em domínio público e capas desenhadas para ela.</sub>

Nasceu de três problemas: perder a página em que parei, não achar onde estudar
um livro de verdade e não enxergar o quanto já li.

> Feita para **uma pessoa, na própria máquina**. Não tem login: quem abre o
> endereço vê e edita tudo. Não exponha à internet como está.

## O que ela faz

**Estante.** Arraste os arquivos (até 200 MB cada) e o título, o autor e a capa
são preenchidos sozinhos. Organize em categorias, na sua ordem, com busca e
filtros.

**Leitor.** Volta sempre para onde você parou, em tema claro, sépia ou escuro.
- Grifos em quatro cores, notas, marcadores e busca, em EPUB e em PDF
- Dicionário, vocabulário e tradução de trechos
- Desenho sobre as páginas do PDF e leitura em voz alta do EPUB
- Reconhecimento de texto em PDF escaneado
- PDF refeito como e-book, com letra ajustável

![O leitor aberto em Dom Casmurro, com trechos grifados em azul, verde e amarelo](docs/imagens/leitor.webp)

**Estudo com IA.** Cada livro tem o seu caderno.
- Um professor que ensina um passo por vez e pede que você explique com as suas
  palavras
- Artigos, mapas mentais e perguntas sobre o livro
- Flashcards com revisão espaçada (FSRS)
- Um parceiro de leitura, para conversar sobre a página aberta

![A conversa com o professor, que pergunta, comenta a resposta e pede uma explicação com as próprias palavras](docs/imagens/estudo.webp)

**Artigos e tradução.** Escreva, cole ou gere um artigo a partir de um vídeo do
YouTube, e traduza PDFs inteiros.

**Painel.** Meta do ano, calendário de leitura e livros terminados por mês.

![O painel: a meta do ano como lombadas numa estante, o calendário do mês e os livros terminados](docs/imagens/painel.webp)

## Como rodar

Você precisa do [Node.js](https://nodejs.org) 24 ou mais novo. O projeto é usado
no Windows; em outros sistemas ainda não foi testado.

```bash
npm install
cp .env.example .env
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
npm run dev
```

Abra <http://localhost:3333>.

### Para usar a IA

As partes com IA usam o [Claude Code](https://code.claude.com) instalado na
máquina, com o login da sua assinatura. Não há chave de API para configurar, e o
uso conta no limite do seu plano. Sem ele, a estante e o leitor funcionam
normalmente.

## Onde ficam os seus dados

Os livros e as capas ficam em `storage/`, e o banco em `dev.db`. Os dois estão
fora do Git: **faça backup deles à parte**.

Ao usar a IA, o que ela precisa ler (a página, um capítulo ou o texto do livro)
é enviado ao Claude. Alguns recursos também consultam a internet, como o
dicionário (Wikcionário) e a legenda dos vídeos do YouTube.

## Como é feita

Next.js 16, React 19, TypeScript, Tailwind CSS 4 e SQLite com Prisma 7. A
leitura usa epub.js e pdf.js; o reconhecimento de texto, Tesseract; e o ditado,
Whisper, quando o navegador não tem o próprio.

| Pasta | O que tem |
|---|---|
| `app/` | As telas e as rotas da API |
| `lib/` | Banco, leitura dos arquivos, IA, OCR e tradução |
| `prisma/` | Modelos e migrações do banco |
| `scripts/` | Trabalhos longos, atalho do Windows e arquivos de teste |
| `docs/imagens/` | As telas deste README |

A arquitetura está explicada no [CLAUDE.md](CLAUDE.md), e as decisões de design
no [DESIGN.md](DESIGN.md).

## Para quem for mexer no código

```bash
npm run lint
npx tsc --noEmit
node scripts/gerar-fixtures.mjs .fixtures
```

Não há testes automatizados. O último comando cria um EPUB e um PDF de exemplo
para testar à mão.

Duas versões estão presas de propósito:

- **Prisma 7.10:** o `latest` do pacote `prisma` chegou a apontar para a versão
  8 ainda em teste, que não combina com o `@prisma/client` 7. Suba os dois
  juntos.
- **`@xmldom/xmldom` 0.8.15, via `overrides`:** o epub.js pede a `^0.7.5`, que
  tem falhas de segurança conhecidas.

## Limitações conhecidas

- **Abra só EPUBs em que você confia.** O epub.js trava sem
  `allowScriptedContent: true`, e com ele um arquivo malicioso conseguiria rodar
  código dentro da aplicação.
- **A rede de casa também enxerga.** O servidor pode ser aberto por outros
  aparelhos da mesma rede, como o celular, e continua sem senha.
