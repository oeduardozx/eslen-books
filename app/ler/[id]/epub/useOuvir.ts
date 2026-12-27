"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Book, Contents, Rendition } from "epubjs";

/// Ler em voz alta, como o Kindle: com as vozes do próprio sistema (no
/// Windows, a Maria e a Francisca; no celular, a do Google), sem mandar o
/// livro para lugar nenhum. Lê frase por frase a partir da página à vista,
/// pinta a frase da vez e vira a página quando ela sai da tela; no fim do
/// capítulo, segue no próximo.

type Frase = { texto: string; range: Range };

const BLOCOS = "p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, dd, dt, pre, td";

/// As frases de um documento do livro, a partir de um ponto. Cada bloco de
/// texto (parágrafo, título, item) é cortado nas frases, e cada frase vira
/// um Range — é ele que se pinta e que diz onde a frase está.
function frasesDesde(doc: Document, inicio: Range | null): Frase[] {
  const blocos = [...doc.querySelectorAll<HTMLElement>(BLOCOS)].filter(
    // Só o bloco mais de dentro: <li><p> não lê duas vezes.
    (b) => !b.querySelector(BLOCOS) && (b.textContent ?? "").trim(),
  );
  const frases: Frase[] = [];
  for (const bloco of blocos) {
    const nos: Text[] = [];
    const andar = doc.createTreeWalker(bloco, NodeFilter.SHOW_TEXT);
    for (let n = andar.nextNode(); n; n = andar.nextNode()) nos.push(n as Text);
    const texto = nos.map((n) => n.data).join("");

    // Do índice no texto do bloco para (nó, deslocamento).
    const ponto = (indice: number): [Text, number] => {
      let resto = indice;
      for (const n of nos) {
        if (resto <= n.data.length) return [n, resto];
        resto -= n.data.length;
      }
      const ultimo = nos[nos.length - 1];
      return [ultimo, ultimo.data.length];
    };

    for (const m of texto.matchAll(/[^.!?…]+(?:[.!?…]+["”»’)]*|$)\s*/g)) {
      const bruto = m[0];
      const limpo = bruto.trim();
      if (!limpo || !/[\p{L}\d]/u.test(limpo)) continue;
      const comeco = (m.index ?? 0) + (bruto.length - bruto.trimStart().length);
      const fim = (m.index ?? 0) + bruto.trimEnd().length;
      const range = doc.createRange();
      range.setStart(...ponto(comeco));
      range.setEnd(...ponto(fim));
      // Frase que termina antes do ponto de partida já ficou para trás (a
      // que atravessa a virada da página é lida inteira).
      if (inicio && range.compareBoundaryPoints(Range.START_TO_END, inicio) <= 0) continue;
      frases.push({ texto: limpo.replace(/\s+/g, " "), range });
    }
  }
  return frases;
}

export function vozesDaLingua(lingua: string | null) {
  const prefixo = (lingua ?? "pt").slice(0, 2).toLowerCase();
  const todas = typeof window !== "undefined" ? window.speechSynthesis?.getVoices() ?? [] : [];
  const daLingua = todas.filter((v) => v.lang.toLowerCase().startsWith(prefixo));
  // Português do Brasil antes do de Portugal; vozes "naturais" primeiro; a
  // Maria (a voz do Windows mais usada) antes do Daniel.
  const nota = (v: SpeechSynthesisVoice) =>
    Number(v.lang === "pt-BR") * 4 + Number(/natural|online/i.test(v.name)) * 2 + Number(/maria|francisca/i.test(v.name));
  return daLingua.sort((a, b) => nota(b) - nota(a));
}

export function useOuvir({
  rendicaoRef,
  livroRef,
  lingua,
}: {
  rendicaoRef: React.RefObject<Rendition | null>;
  livroRef: React.RefObject<Book | null>;
  lingua: string | null;
}) {
  const [estado, setEstado] = useState<"parado" | "lendo" | "pausado">("parado");
  const [velocidade, setVelocidade] = useState(1);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);
  const [voz, setVoz] = useState<string | null>(null);

  const fila = useRef<{ frases: Frase[]; i: number; contents: Contents | null }>({
    frases: [],
    i: 0,
    contents: null,
  });
  const marcada = useRef<string | null>(null);
  const ativo = useRef(false);
  const ajustes = useRef({ velocidade: 1, voz: null as string | null });

  // Só no navegador: no servidor (e na hidratação) conta como indisponível,
  // para o botão não aparecer de um lado e não do outro.
  const disponivel = useSyncExternalStore(
    () => () => {},
    () => "speechSynthesis" in window,
    () => false,
  );

  // As vozes chegam depois, no Chrome.
  useEffect(() => {
    if (!disponivel) return;
    const carregar = () => {
      const lista = vozesDaLingua(lingua);
      setVozes(lista);
      setVoz((atual) => atual ?? lista[0]?.name ?? null);
    };
    carregar();
    window.speechSynthesis.addEventListener("voiceschanged", carregar);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", carregar);
  }, [disponivel, lingua]);

  useEffect(() => {
    ajustes.current = { velocidade, voz };
  }, [velocidade, voz]);

  const desmarcar = useCallback(() => {
    const r = rendicaoRef.current;
    if (r && marcada.current) {
      try {
        r.annotations.remove(marcada.current, "highlight");
      } catch {
        // a frase já saiu da renderização
      }
    }
    marcada.current = null;
  }, [rendicaoRef]);

  /// Monta a fila do capítulo à vista, a partir do começo da página.
  const montarFila = useCallback(
    (doComeco: boolean) => {
      const r = rendicaoRef.current;
      if (!r) return false;
      let local: { start: { cfi: string; index: number } } | null = null;
      try {
        local = r.currentLocation() as unknown as { start: { cfi: string; index: number } };
      } catch {
        // o livro ainda não abriu
      }
      if (!local?.start) return false;
      const contents = (r.getContents() as unknown as Contents[]).find(
        (c) => (c as unknown as { sectionIndex: number }).sectionIndex === local.start.index,
      );
      if (!contents) return false;
      let inicio: Range | null = null;
      if (!doComeco) {
        try {
          inicio = contents.range(local.start.cfi);
        } catch {
          inicio = null;
        }
      }
      fila.current = { frases: frasesDesde(contents.document, inicio), i: 0, contents };
      return true;
    },
    [rendicaoRef],
  );

  // A fala chama a si mesma (frase seguinte, capítulo seguinte): pela ref,
  // que sempre tem a versão de agora.
  const falarRef = useRef<() => void>(() => {});
  const falar = useCallback(async () => {
    const r = rendicaoRef.current;
    if (!r || !ativo.current) return;
    const { frases, i, contents } = fila.current;

    // Acabou o capítulo: vai para o próximo e recomeça a fila.
    if (i >= frases.length) {
      desmarcar();
      const local = r.currentLocation() as unknown as { start: { index: number } };
      const proxima = livroRef.current?.spine.get(local.start.index + 1);
      if (!proxima) {
        ativo.current = false;
        setEstado("parado");
        return;
      }
      await r.display(proxima.href);
      if (!ativo.current) return;
      montarFila(true);
      falarRef.current();
      return;
    }

    const frase = frases[i];
    if (contents) {
      try {
        const cfi = contents.cfiFromRange(frase.range);
        desmarcar();
        r.annotations.highlight(cfi, {}, () => {}, "ouvindo", {
          fill: "#7ea6ff",
          "fill-opacity": "0.3",
        });
        marcada.current = cfi;
        // A frase saiu da página: vira (ou rola) até ela.
        const fim = (r.currentLocation() as unknown as { end: { cfi: string } }).end?.cfi;
        const EpubCFI = (await import("epubjs")).EpubCFI;
        if (fim && new EpubCFI().compare(cfi, fim) > 0) await r.display(cfi);
      } catch {
        // pintar é conforto; a leitura segue
      }
    }

    const fala = new SpeechSynthesisUtterance(frase.texto);
    fala.lang = (lingua ?? "pt").startsWith("en") ? "en-US" : "pt-BR";
    const escolhida = window.speechSynthesis.getVoices().find((v) => v.name === ajustes.current.voz);
    if (escolhida) {
      fala.voice = escolhida;
      fala.lang = escolhida.lang;
    }
    fala.rate = ajustes.current.velocidade;
    fala.onend = () => {
      if (!ativo.current) return;
      fila.current.i++;
      falarRef.current();
    };
    fala.onerror = (e) => {
      // "interrupted"/"canceled" é o parar e o trocar de velocidade.
      if (e.error === "interrupted" || e.error === "canceled") return;
      fila.current.i++;
      if (ativo.current) falarRef.current();
    };
    window.speechSynthesis.speak(fala);
  }, [rendicaoRef, livroRef, lingua, desmarcar, montarFila]);
  useEffect(() => {
    falarRef.current = falar;
  }, [falar]);

  const comecar = useCallback(() => {
    if (!disponivel) return;
    window.speechSynthesis.cancel();
    if (!montarFila(false)) return;
    ativo.current = true;
    setEstado("lendo");
    falar();
  }, [disponivel, montarFila, falar]);

  const parar = useCallback(() => {
    ativo.current = false;
    if (disponivel) window.speechSynthesis.cancel();
    desmarcar();
    setEstado("parado");
  }, [disponivel, desmarcar]);

  const pausar = useCallback(() => {
    window.speechSynthesis.pause();
    setEstado("pausado");
  }, []);

  const continuar = useCallback(() => {
    window.speechSynthesis.resume();
    setEstado("lendo");
  }, []);

  /// Trocar velocidade ou voz no meio: repete a frase da vez com o ajuste novo.
  const reajustar = useCallback(() => {
    if (!ativo.current) return;
    window.speechSynthesis.cancel();
    setEstado("lendo");
    setTimeout(() => falar(), 50);
  }, [falar]);

  // Sair do livro para a leitura.
  useEffect(() => () => {
    ativo.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  return {
    disponivel,
    estado,
    comecar,
    parar,
    pausar,
    continuar,
    velocidade,
    mudarVelocidade: (v: number) => {
      setVelocidade(v);
      ajustes.current.velocidade = v;
      reajustar();
    },
    vozes,
    voz,
    mudarVoz: (v: string) => {
      setVoz(v);
      ajustes.current.voz = v;
      reajustar();
    },
  };
}
