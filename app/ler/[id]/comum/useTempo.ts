"use client";

import { useEffect, useRef, useState } from "react";

/// Mede o tempo de leitura e aprende a sua velocidade.
///
/// Conta só enquanto a aba está à vista e houve atividade no último minuto e
/// meio — livro aberto esquecido na tela não é leitura. Manda para o servidor
/// em pedaços de meio minuto, que viram minutos no painel.
///
/// A velocidade (segundos por página) sai de páginas vencidas uma a uma:
/// saltos pelo sumário ou pela barra não contam, nem página passada em menos
/// de 4 segundos (folheando) ou em mais de 10 minutos (pausa).

export type Marco = { secao: string; indice: number };

const CHAVE = "eslen_velocidade_por_livro";
const TIQUE_MS = 5000;
const INATIVO_MS = 90_000;
const ENVIO_S = 30;

function lerVelocidade(id: string): number | null {
  try {
    const v = Number(JSON.parse(localStorage.getItem(CHAVE) ?? "{}")[id]);
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function gravarVelocidade(id: string, segundos: number) {
  try {
    const mapa = JSON.parse(localStorage.getItem(CHAVE) ?? "{}");
    mapa[id] = Math.round(segundos * 10) / 10;
    localStorage.setItem(CHAVE, JSON.stringify(mapa));
  } catch {
    // sem armazenamento, a estimativa recomeça na próxima abertura
  }
}

function enviar(id: string, segundos: number) {
  if (segundos < 1) return;
  fetch(`/api/livros/${id}/tempo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ segundos: Math.min(Math.round(segundos), 120) }),
    // Sobrevive ao fechar a aba.
    keepalive: true,
  }).catch(() => {});
}

export function useTempo(id: string, marco: Marco | null) {
  const [segundosPorPagina, setSegundosPorPagina] = useState<number | null>(
    null,
  );
  const ultimaAtividade = useRef(0);
  const pendente = useRef(0);
  const anterior = useRef<{ marco: Marco; desde: number } | null>(null);

  useEffect(() => {
    // localStorage só existe no navegador; lido depois de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSegundosPorPagina(lerVelocidade(id));
    ultimaAtividade.current = Date.now();
  }, [id]);

  // Atividade: qualquer gesto de quem está lendo.
  useEffect(() => {
    const marcar = () => {
      ultimaAtividade.current = Date.now();
    };
    const eventos = ["mousemove", "keydown", "wheel", "pointerdown", "scroll"];
    for (const e of eventos) {
      window.addEventListener(e, marcar, { passive: true, capture: true });
    }
    return () => {
      for (const e of eventos) {
        window.removeEventListener(e, marcar, { capture: true });
      }
    };
  }, []);

  // Relógio e envio.
  useEffect(() => {
    const relogio = window.setInterval(() => {
      const ativo =
        document.visibilityState === "visible" &&
        Date.now() - ultimaAtividade.current < INATIVO_MS;
      if (!ativo) return;
      pendente.current += TIQUE_MS / 1000;
      if (pendente.current >= ENVIO_S) {
        enviar(id, pendente.current);
        pendente.current = 0;
      }
    }, TIQUE_MS);

    const despachar = () => {
      enviar(id, pendente.current);
      pendente.current = 0;
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") despachar();
    };
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", despachar);

    return () => {
      window.clearInterval(relogio);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", despachar);
      despachar();
    };
  }, [id]);

  // Velocidade: página vencida uma a uma, na mesma seção.
  const secao = marco?.secao;
  const indice = marco?.indice;
  useEffect(() => {
    if (secao === undefined || indice === undefined) return;
    const agora = Date.now();
    ultimaAtividade.current = agora;
    const antes = anterior.current;
    anterior.current = { marco: { secao, indice }, desde: agora };
    if (!antes || antes.marco.secao !== secao || indice !== antes.marco.indice + 1) {
      return;
    }

    const segundos = (agora - antes.desde) / 1000;
    if (segundos < 4 || segundos > 600) return;
    setSegundosPorPagina((atual) => {
      const nova = atual ? atual * 0.8 + segundos * 0.2 : segundos;
      gravarVelocidade(id, nova);
      return nova;
    });
  }, [id, secao, indice]);

  return segundosPorPagina;
}

/// "14 min no capítulo", "menos de 1 min", ou nada sem estimativa.
export function tempoRestante(paginas: number, segundosPorPagina: number | null) {
  if (!segundosPorPagina || paginas <= 0) return null;
  const minutos = Math.round((paginas * segundosPorPagina) / 60);
  if (minutos < 1) return "menos de 1 min";
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}
