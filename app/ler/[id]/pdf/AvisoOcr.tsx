"use client";

import { ScanText, X } from "lucide-react";
import type { EstadoOcr } from "./ocr";

/// Pílula no alto do leitor para PDF sem texto legível: oferece o
/// reconhecimento de texto e, enquanto ele roda, mostra quantas páginas já
/// foram lidas. Some quando o livro já tem texto.
export default function AvisoOcr({
  estado,
  aoIniciar,
  aoDispensar,
}: {
  estado: EstadoOcr;
  aoIniciar: () => void;
  aoDispensar: () => void;
}) {
  const { rodando, erro, feitas, total, precisa } = estado;
  if (!rodando && !erro && (!precisa || (total > 0 && feitas >= total))) return null;

  const pilula =
    "pointer-events-auto flex items-center gap-2 rounded-full bg-(--l-pilula) py-1 pr-1 pl-3.5 text-[12px] text-white shadow-lg";

  if (rodando) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center">
        <p className={`${pilula} pr-3.5`} role="status" aria-live="polite">
          <ScanText className="size-3.5 animate-pulse" aria-hidden="true" />
          Reconhecendo o texto · {feitas} de {total || "…"} páginas
          <span className="text-white/65">— pode continuar lendo</span>
        </p>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center">
      <div className={pilula} role="status">
        <ScanText className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {erro ??
            "Este PDF não tem texto legível: grifo, busca e estudo não funcionam direito."}
        </span>
        <button
          type="button"
          onClick={aoIniciar}
          className="h-7 rounded-full bg-white px-3 font-medium text-[#1f2430] hover:bg-white/90"
        >
          {erro || feitas > 0 ? "Continuar reconhecimento" : "Reconhecer texto"}
        </button>
        <button
          type="button"
          onClick={aoDispensar}
          aria-label="Agora não"
          title="Agora não"
          className="flex size-7 items-center justify-center rounded-full hover:bg-white/10"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
