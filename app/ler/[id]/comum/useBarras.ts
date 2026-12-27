"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/// Modo foco: as barras de cima e de baixo somem enquanto você lê e voltam
/// quando o mouse chega perto de uma borda, como no Kindle.
///
/// `fixas` segura as barras na tela — com um menu aberto, uma gaveta ou o
/// desenho ligado, sumir seria tirar o chão de quem está usando.
export function useBarras(foco: boolean, fixas: boolean) {
  const [acordadas, setAcordadas] = useState(true);
  const sobreBarra = useRef(false);
  const espera = useRef(0);

  const adormecer = useCallback(() => {
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => {
      if (!sobreBarra.current) setAcordadas(false);
    }, 2200);
  }, []);

  const acordar = useCallback(() => {
    setAcordadas(true);
    adormecer();
  }, [adormecer]);

  /// Para o EPUB, cujo mouse se move dentro de um iframe: recebe a altura
  /// já convertida para a janela.
  const aoMover = useCallback(
    (y: number) => {
      if (y < 72 || y > window.innerHeight - 96) acordar();
    },
    [acordar],
  );

  useEffect(() => {
    if (!foco) return;
    const mover = (e: MouseEvent) => aoMover(e.clientY);
    window.addEventListener("mousemove", mover);
    adormecer();
    return () => {
      window.removeEventListener("mousemove", mover);
      window.clearTimeout(espera.current);
    };
  }, [foco, aoMover, adormecer]);

  /// No celular não há mouse chegando na borda: um toque no meio da página
  /// mostra as barras, e outro esconde — sem sumirem sozinhas no meio.
  const alternar = useCallback(() => {
    window.clearTimeout(espera.current);
    setAcordadas((a) => !a);
  }, []);

  const visiveis = !foco || fixas || acordadas;

  /// Espalhar nas barras: com o mouse em cima, elas não somem.
  const segurar = {
    onMouseEnter: () => {
      sobreBarra.current = true;
      setAcordadas(true);
    },
    onMouseLeave: () => {
      sobreBarra.current = false;
      adormecer();
    },
  };

  return { visiveis, aoMover, acordar, alternar, segurar };
}
