import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";

// As duas fontes ficam no projeto (app/fontes, o alfabeto latino do Google
// Fonts, variáveis). Pelo next/font/google, o Turbopack quebrava quando o
// Google devolvia endereços no formato "/l/font?kit=…&skey=…" — e no
// `next dev` o erro ficava gravado até reiniciar (vercel/next.js#99114).

/// Letra de forma: é a voz do app — títulos, dados, botões.
const jakarta = localFont({
  src: "./fontes/plus-jakarta-sans-latin.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-forma",
});

/// Letra à mão: é a voz de quem lê — anotações, "parei aqui", rótulos de
/// caderno. Nunca carrega dado que precise ser lido com precisão.
const caveat = localFont({
  src: "./fontes/caveat-latin.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-mao",
});

export const metadata: Metadata = {
  title: { default: "Eslen Books", template: "%s · Eslen Books" },
  description:
    "Sua biblioteca de livros digitais — ler, grifar e estudar num lugar só.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#191c22" },
  ],
};

/// Liga o tema escuro antes da primeira pintura: a escolha guardada, ou o
/// tema do sistema. Depois do React seria tarde — a página piscaria branca.
const TEMA_ANTES_DE_PINTAR = `(function(){try{var t=localStorage.getItem("eslen_tema_app");var e=t?t==="escuro":matchMedia("(prefers-color-scheme: dark)").matches;if(e)document.documentElement.classList.add("dark")}catch(_){}})()`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Extensão do navegador (corretor, tema escuro, tradutor) põe atributo no
  // <html> e no <body> antes do React, e isso vira erro de hidratação. O
  // aviso fica calado só nesses dois; o que houver dentro continua avisando.
  return (
    <html
      lang="pt-BR"
      className={`${jakarta.variable} ${caveat.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <Script id="tema-antes-de-pintar" strategy="beforeInteractive">
          {TEMA_ANTES_DE_PINTAR}
        </Script>
        {children}
      </body>
    </html>
  );
}
