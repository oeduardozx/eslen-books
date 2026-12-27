import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O pdf.js roda também no servidor, para as ferramentas de estudo lerem o
  // texto do livro. Empacotado, ele se perde procurando o próprio worker; por
  // `require` direto do node_modules, funciona.
  // O tesseract (OCR) também: ele abre o próprio worker e o modelo de
  // língua por caminho no disco.
  serverExternalPackages: ["pdfjs-dist", "tesseract.js", "@napi-rs/canvas"],
  // Para abrir no celular, pela rede de casa (http://192.168.x.x:3000): sem
  // isto o `next dev` recusa os arquivos dele a outro endereço que não o
  // localhost, e a página fica sem JavaScript.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  experimental: {
    // O cache em disco do Turbopack no `next dev` (ligado por padrão desde o
    // 16.1) ficou corrompido duas vezes quando o servidor foi derrubado no
    // meio do trabalho — ao fechar o app, por exemplo. No reinício seguinte,
    // todas as rotas de /api/livros/[id]/… davam 404 e nenhum PDF abria.
    // Sem o cache, o servidor sobe um pouco mais devagar, mas sempre certo.
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
