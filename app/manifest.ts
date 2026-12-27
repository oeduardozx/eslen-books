import type { MetadataRoute } from "next";

/// Para o celular: "Adicionar à tela inicial" põe o Eslen Books com nome e
/// ícone próprios, abrindo em tela cheia, sem a barra do navegador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Eslen Books",
    short_name: "Eslen",
    description: "Sua biblioteca de livros digitais — ler, grifar e estudar num lugar só.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbfbf8",
    theme_color: "#ffffff",
    lang: "pt-BR",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
