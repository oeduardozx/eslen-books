"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef } from "react";

/// Miniaturas guardadas por documento: reabrir a gaveta não redesenha tudo.
const guardadas = new WeakMap<PDFDocumentProxy, Map<number, string>>();

const LARGURA = 104;

/// As páginas em miniatura, como no leitor de PDF do Firefox. Só desenha as
/// que aparecem na gaveta, uma de cada vez; as páginas com grifo, nota ou
/// desenho ganham uma marquinha.
export default function Miniaturas({
  doc,
  total,
  atual,
  marcas,
  irPara,
}: {
  doc: PDFDocumentProxy;
  total: number;
  atual: number;
  marcas: Map<number, { grifo: boolean; nota: boolean; desenho: boolean }>;
  irPara: (n: number) => void;
}) {
  const lista = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const raiz = lista.current;
    if (!raiz) return;
    let cache = guardadas.get(doc);
    if (!cache) {
      cache = new Map();
      guardadas.set(doc, cache);
    }
    const memoria = cache;
    const fila: HTMLImageElement[] = [];
    let ocupado = false;
    let vivo = true;

    async function processar() {
      if (ocupado) return;
      ocupado = true;
      while (vivo && fila.length) {
        const img = fila.shift()!;
        const numero = Number(img.dataset.pagina);
        if (img.src) continue;
        let url = memoria.get(numero);
        if (!url) {
          try {
            const pagina = await doc.getPage(numero);
            const base = pagina.getViewport({ scale: 1 });
            const escala = (LARGURA * 2) / base.width;
            const vp = pagina.getViewport({ scale: escala });
            const tela = document.createElement("canvas");
            tela.width = vp.width;
            tela.height = vp.height;
            await pagina.render({ canvas: tela, viewport: vp }).promise;
            url = tela.toDataURL("image/jpeg", 0.7);
            memoria.set(numero, url);
          } catch {
            continue;
          }
        }
        if (vivo) img.src = url;
      }
      ocupado = false;
    }

    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) {
            const img = e.target as HTMLImageElement;
            const pronta = memoria.get(Number(img.dataset.pagina));
            if (pronta) img.src = pronta;
            else if (!fila.includes(img)) fila.push(img);
          }
        }
        processar();
      },
      { root: raiz.closest("[data-rolagem]"), rootMargin: "200px 0px" },
    );
    for (const img of raiz.querySelectorAll("img")) observador.observe(img);

    return () => {
      vivo = false;
      observador.disconnect();
    };
  }, [doc, total]);

  // A página atual à vista quando a gaveta abre.
  useEffect(() => {
    lista.current
      ?.querySelector(`[data-item="${atual}"]`)
      ?.scrollIntoView({ block: "center" });
    // Só ao abrir: rolar a cada página virada tiraria a gaveta da mão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ol ref={lista} className="grid grid-cols-2 gap-x-3 gap-y-4">
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
        const m = marcas.get(n);
        return (
          <li key={n} data-item={n}>
            <button
              type="button"
              onClick={() => irPara(n)}
              aria-label={`Página ${n}`}
              aria-current={n === atual ? "page" : undefined}
              className="group block w-full text-center"
            >
              <span
                className={`relative block overflow-hidden rounded-[3px] bg-white shadow-[0_0_0_1px_rgb(31_36_48/0.1)] transition-shadow ${
                  n === atual
                    ? "shadow-[0_0_0_2.5px_var(--acento)]"
                    : "group-hover:shadow-[0_0_0_2px_var(--l-fio)]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  data-pagina={n}
                  alt=""
                  className="block aspect-[3/4] w-full object-contain"
                />
                {m && (
                  <span className="absolute top-1 right-1 flex gap-0.5">
                    {m.grifo && <span title="Tem grifo" className="size-2 rounded-full bg-grifo" />}
                    {m.nota && <span title="Tem nota" className="size-2 rounded-[1px] bg-post-it ring-1 ring-acento/40" />}
                    {m.desenho && <span title="Tem desenho" className="size-2 rounded-full bg-acento" />}
                  </span>
                )}
              </span>
              <span
                className={`mt-1 block text-[11px] tabular-nums ${
                  n === atual ? "font-bold text-(--l-realce-tinta)" : "text-(--l-tinta-2)"
                }`}
              >
                {n}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
