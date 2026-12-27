"use client";

import { Loader2, ScanText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export type SituacaoOcr = {
  total: number;
  feitas: number;
  rodando: boolean;
  erro: string | null;
  /// Mais de um terço do PDF sem texto legível.
  precisa: boolean;
};

/// PDF sem texto legível (escaneado, ou de fonte embaralhada): a IA não tem o
/// que ler, e o livro fica sem capítulos. Aqui dá para mandar reconhecer o
/// texto (OCR) — roda no servidor, e no fim a página recarrega com os
/// capítulos achados.
export default function ReconhecerTexto({
  livro,
  inicial,
}: {
  livro: string;
  inicial: SituacaoOcr;
}) {
  const router = useRouter();
  const [situacao, setSituacao] = useState(inicial);
  const { rodando, erro, feitas, total, precisa } = situacao;

  useEffect(() => {
    if (!rodando) return;
    const relogio = window.setInterval(async () => {
      const r = await fetch(`/api/livros/${livro}/ocr`).catch(() => null);
      if (!r?.ok) return;
      const nova = (await r.json()) as SituacaoOcr;
      setSituacao(nova);
      if (!nova.rodando) router.refresh();
    }, 4000);
    return () => window.clearInterval(relogio);
  }, [rodando, livro, router]);

  async function iniciar() {
    const r = await fetch(`/api/livros/${livro}/ocr`, { method: "POST" }).catch(() => null);
    if (r?.ok) setSituacao({ ...(await r.json()), precisa: true });
  }

  if (!rodando && !erro && !precisa) return null;

  if (rodando) {
    return (
      <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-acento-fundo px-4 py-3 text-[13px] text-acento-forte" aria-live="polite">
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        <p className="flex-1 leading-snug">
          Reconhecendo o texto do livro · {feitas} de {total || "…"} páginas
          <span className="text-tinta-2">
            {" "}
            — uns 3 segundos por página; pode sair da página que continua.
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-acento-fundo px-4 py-3 text-[13px] text-acento-forte">
      <ScanText className="size-4 shrink-0" aria-hidden="true" />
      <p className="flex-1 leading-snug">
        {erro ??
          "Este PDF não tem texto legível — a IA não consegue ler o livro, e os capítulos não aparecem."}
        <span className="text-tinta-2">
          {" "}
          O reconhecimento de texto lê as páginas como imagem e resolve isso.
        </span>
      </p>
      <button
        type="button"
        onClick={iniciar}
        className="shrink-0 rounded-full bg-acento px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-acento-forte"
      >
        {erro || feitas > 0 ? "Continuar reconhecimento" : "Reconhecer texto"}
      </button>
    </div>
  );
}
