"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/// Ditado por voz para uma caixa de texto.
///
/// Onde o navegador reconhece fala (Chrome, Edge, Safari, Android), o texto
/// sai ao vivo, enquanto a pessoa fala. O Zen e o Firefox não reconhecem:
/// lá o áudio é gravado e, ao parar, vai para /api/transcrever, que roda o
/// Whisper aqui na máquina.
///
/// Os dois precisam de microfone, e o navegador só libera microfone em
/// localhost ou HTTPS — pelo IP da rede local, no celular, não funciona.

type ReconhecimentoDeFala = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/// O navegador tem o reconhecimento mas ele não funciona (Chromium sem o
/// serviço de voz do Google, por exemplo): daí em diante, vai pelo Whisper.
let reconhecimentoQuebrado = false;

function reconhecedor(): (new () => ReconhecimentoDeFala) | null {
  if (typeof window === "undefined" || reconhecimentoQuebrado) return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => ReconhecimentoDeFala;
    webkitSpeechRecognition?: new () => ReconhecimentoDeFala;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type Ditado = {
  /// "parado" · "ouvindo" · "transcrevendo" (só no caminho do Whisper)
  estado: "parado" | "ouvindo" | "transcrevendo";
  /// O que está sendo dito e ainda pode mudar (só no reconhecimento ao vivo).
  provisorio: string;
  /// Segundos gravados, no caminho do Whisper.
  segundos: number;
  erro: string | null;
  alternar: () => void;
};

export function useDitado(aoTexto: (texto: string) => void): Ditado {
  const [estado, setEstado] = useState<Ditado["estado"]>("parado");
  const [provisorio, setProvisorio] = useState("");
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const parar = useRef<(() => void) | null>(null);
  const aoTextoRef = useRef(aoTexto);
  useEffect(() => {
    aoTextoRef.current = aoTexto;
  }, [aoTexto]);

  // Saiu da tela no meio do ditado: solta o microfone.
  useEffect(() => () => parar.current?.(), []);

  const aoVivo = useCallback((Reconhecedor: new () => ReconhecimentoDeFala, seQuebrar: () => void) => {
    const r = new Reconhecedor();
    r.lang = "pt-BR";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let parcial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const resultado = e.results[i];
        if (resultado.isFinal) aoTextoRef.current(resultado[0].transcript.trim());
        else parcial += resultado[0].transcript;
      }
      setProvisorio(parcial.trim());
    };
    r.onerror = (e) => {
      if (e.error === "network" || e.error === "service-not-allowed" || e.error === "language-not-supported") {
        reconhecimentoQuebrado = true;
        r.onend = null;
        setProvisorio("");
        parar.current = null;
        seQuebrar();
        return;
      }
      if (e.error === "not-allowed") setErro("O navegador não liberou o microfone.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setErro("O ditado parou. Tente de novo.");
    };
    r.onend = () => {
      setProvisorio("");
      setEstado("parado");
      parar.current = null;
    };
    r.start();
    parar.current = () => r.stop();
    setEstado("ouvindo");
  }, []);

  const gravando = useCallback(async () => {
    let fluxo: MediaStream;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setErro("O navegador não liberou o microfone.");
      return;
    }
    const gravador = new MediaRecorder(fluxo);
    const pedacos: Blob[] = [];
    const inicio = Date.now();
    const relogio = window.setInterval(() => setSegundos(Math.round((Date.now() - inicio) / 1000)), 500);
    gravador.ondataavailable = (e) => pedacos.push(e.data);
    gravador.onstop = async () => {
      window.clearInterval(relogio);
      fluxo.getTracks().forEach((t) => t.stop());
      parar.current = null;
      setEstado("transcrevendo");
      try {
        const audio = await new Blob(pedacos, { type: gravador.mimeType }).arrayBuffer();
        // O Whisper quer áudio cru, mono, a 16 kHz: o navegador decodifica e
        // reamostra; o servidor só transcreve.
        const contexto = new AudioContext();
        const decodificado = await contexto.decodeAudioData(audio);
        await contexto.close();
        const offline = new OfflineAudioContext(1, Math.ceil(decodificado.duration * 16000), 16000);
        const fonte = offline.createBufferSource();
        fonte.buffer = decodificado;
        fonte.connect(offline.destination);
        fonte.start();
        const amostras = (await offline.startRendering()).getChannelData(0);
        const r = await fetch("/api/transcrever", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: new Blob([amostras.slice().buffer]),
        });
        const json = (await r.json().catch(() => ({}))) as { texto?: string; erro?: string };
        if (!r.ok) throw new Error(json.erro ?? "Não deu para transcrever.");
        if (json.texto?.trim()) aoTextoRef.current(json.texto.trim());
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não deu para transcrever.");
      } finally {
        setEstado("parado");
        setSegundos(0);
      }
    };
    gravador.start();
    parar.current = () => gravador.state !== "inactive" && gravador.stop();
    setSegundos(0);
    setEstado("ouvindo");
  }, []);

  const alternar = useCallback(() => {
    setErro(null);
    if (parar.current) {
      parar.current();
      return;
    }
    if (estado !== "parado") return;
    const Reconhecedor = reconhecedor();
    if (Reconhecedor) aoVivo(Reconhecedor, () => void gravando());
    else void gravando();
  }, [estado, aoVivo, gravando]);

  return { estado, provisorio, segundos, erro, alternar };
}
