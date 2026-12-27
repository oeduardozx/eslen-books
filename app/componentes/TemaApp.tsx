"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { gravarPreferencias } from "@/app/ler/[id]/preferencias";

const CHAVE = "eslen_tema_app";

/// O <html> com a classe `dark` é a fonte da verdade: o script do layout a
/// liga antes de pintar, e este botão troca.
function assinar(aviso: () => void) {
  const observador = new MutationObserver(aviso);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observador.disconnect();
}
const escuroAgora = () => document.documentElement.classList.contains("dark");

/// A lua (ou o sol) no topo: liga e desliga o caderno à noite. A escolha
/// fica guardada e passa a valer no lugar do tema do sistema. O leitor
/// acompanha — escurecer o app escurece a página do livro, que ainda pode
/// virar sépia pelo "Aa".
export default function TemaApp() {
  const escuro = useSyncExternalStore(assinar, escuroAgora, () => false);

  function trocar() {
    const novo = !escuro;
    document.documentElement.classList.toggle("dark", novo);
    try {
      localStorage.setItem(CHAVE, novo ? "escuro" : "claro");
    } catch {
      // sem armazenamento, vale só até fechar
    }
    gravarPreferencias({ tema: novo ? "escuro" : "claro" });
  }

  return (
    <button
      type="button"
      onClick={trocar}
      aria-label={escuro ? "Tema claro" : "Tema escuro"}
      title={escuro ? "Acender a luz" : "Apagar a luz (tema escuro)"}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-tinta-2 transition-colors hover:bg-barra hover:text-tinta"
    >
      {escuro ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
    </button>
  );
}
