"use client";

import { useEffect, useRef, useState } from "react";
import {
  desenhar,
  desenharTraco,
  tocaTraco,
  type DesenhoPagina,
  type Ferramenta,
  type TextoSolto,
  type Traco,
} from "./desenho";

/// O desenho de uma página: um canvas para os traços e, por cima, os textos
/// soltos. Com uma ferramenta ligada, a camada recebe o mouse; sem, deixa
/// passar tudo para o texto do livro.
export default function CamadaDesenho({
  desenho,
  ferramenta,
  largura,
  altura,
  aoMudar,
}: {
  desenho: DesenhoPagina;
  ferramenta: Ferramenta | null;
  largura: number;
  altura: number;
  /// `registrar: false` para mudanças que não merecem um passo no
  /// "desfazer" — cada letra digitada num texto solto, por exemplo.
  aoMudar: (novo: DesenhoPagina, registrar?: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const atual = useRef<Traco | null>(null);
  const apagou = useRef(false);
  const [editando, setEditando] = useState<string | null>(null);

  // Redesenha tudo quando o desenho ou o tamanho mudam.
  useEffect(() => {
    const c = canvas.current;
    if (!c || largura === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(largura * dpr);
    c.height = Math.round(altura * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    desenhar(ctx, desenho.tracos, largura, altura);
  }, [desenho.tracos, largura, altura]);

  function ponto(e: React.PointerEvent): [number, number] {
    const r = canvas.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  function apagarEm(x: number, y: number) {
    const restantes = desenho.tracos.filter(
      (t) => !tocaTraco(t, x, y, largura / altura, 0.012),
    );
    if (restantes.length !== desenho.tracos.length) {
      apagou.current = true;
      aoMudar({ ...desenho, tracos: restantes });
    }
  }

  function aoApertar(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!ferramenta || e.button !== 0) return;
    e.preventDefault();
    try {
      // Segue o traço mesmo se o mouse sair da página no meio.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ponteiro que o navegador não reconhece: desenha sem captura
    }
    const [x, y] = ponto(e);

    if (ferramenta.tipo === "borracha") {
      apagarEm(x, y);
      return;
    }
    if (ferramenta.tipo === "texto") {
      const novo: TextoSolto = {
        id: Math.random().toString(36).slice(2, 10),
        x,
        y,
        texto: "",
        cor: ferramenta.cor,
      };
      aoMudar({ ...desenho, textos: [...desenho.textos, novo] });
      setEditando(novo.id);
      return;
    }
    atual.current = {
      tipo: ferramenta.tipo,
      cor: ferramenta.cor,
      espessura: ferramenta.espessura,
      pontos: [[x, y]],
    };
  }

  function aoMover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!ferramenta) return;
    if (ferramenta.tipo === "borracha" && e.buttons === 1) {
      const [x, y] = ponto(e);
      apagarEm(x, y);
      return;
    }
    const traco = atual.current;
    if (!traco) return;
    const [x, y] = ponto(e);
    const [ux, uy] = traco.pontos[traco.pontos.length - 1];
    // Pontos colados não acrescentam nada e incham o banco.
    if (Math.abs(x - ux) < 0.0015 && Math.abs(y - uy) < 0.0015) return;
    // Marca-texto livre anda em linha reta, como régua.
    traco.pontos.push(traco.tipo === "marca" ? [x, traco.pontos[0][1]] : [x, y]);

    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (traco.tipo === "marca") {
      // Transparência não soma bem aos pedaços: redesenha a página inteira.
      desenhar(ctx, [...desenho.tracos, traco], largura, altura);
    } else {
      desenharTraco(
        ctx,
        { ...traco, pontos: traco.pontos.slice(-3) },
        largura,
        altura,
        largura / 1000,
      );
    }
  }

  function aoSoltar() {
    const traco = atual.current;
    atual.current = null;
    if (traco) aoMudar({ ...desenho, tracos: [...desenho.tracos, traco] });
    apagou.current = false;
  }

  function mudarTexto(id: string, texto: string) {
    aoMudar(
      {
        ...desenho,
        textos: desenho.textos.map((t) => (t.id === id ? { ...t, texto } : t)),
      },
      false,
    );
  }

  function terminarTexto(id: string) {
    setEditando(null);
    const t = desenho.textos.find((x) => x.id === id);
    if (t && !t.texto.trim()) {
      aoMudar({ ...desenho, textos: desenho.textos.filter((x) => x.id !== id) });
    }
  }

  const tamanhoLetra = Math.max(largura * 0.024, 12);

  return (
    <>
      <canvas
        ref={canvas}
        className="pdf-desenho"
        data-ativo={Boolean(ferramenta)}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        style={{
          cursor:
            ferramenta?.tipo === "borracha"
              ? "cell"
              : ferramenta?.tipo === "texto"
                ? "text"
                : undefined,
        }}
      />
      {desenho.textos.length > 0 && (
        <div className="pdf-marcas" style={{ pointerEvents: "none" }}>
          {desenho.textos.map((t) =>
            editando === t.id ? (
              <textarea
                key={t.id}
                autoFocus
                value={t.texto}
                onChange={(e) => mudarTexto(t.id, e.target.value)}
                onBlur={() => terminarTexto(t.id)}
                onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
                aria-label="Texto na página"
                placeholder="escreve…"
                rows={2}
                className="font-mao absolute min-w-40 resize bg-post-it/70 p-1 leading-[1.1] outline-2 outline-acento/60"
                style={{
                  left: `${t.x * 100}%`,
                  top: `${t.y * 100}%`,
                  color: t.cor,
                  fontSize: tamanhoLetra,
                  pointerEvents: "auto",
                }}
              />
            ) : (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (ferramenta?.tipo === "borracha") {
                    aoMudar({
                      ...desenho,
                      textos: desenho.textos.filter((x) => x.id !== t.id),
                    });
                  } else if (ferramenta) {
                    setEditando(t.id);
                  }
                }}
                className="font-mao absolute p-1 text-left leading-[1.1] whitespace-pre-wrap"
                style={{
                  left: `${t.x * 100}%`,
                  top: `${t.y * 100}%`,
                  color: t.cor,
                  fontSize: tamanhoLetra,
                  pointerEvents: ferramenta ? "auto" : "none",
                  cursor: ferramenta ? "pointer" : "default",
                }}
              >
                {t.texto}
              </button>
            ),
          )}
        </div>
      )}
    </>
  );
}
