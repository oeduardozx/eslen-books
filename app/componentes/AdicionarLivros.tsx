"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { analisarPdf } from "@/lib/analisar-pdf";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

type Etapa = "enviando" | "analisando" | "pronto" | "erro";
type Item = { nome: string; etapa: Etapa; detalhe?: string };

export default function AdicionarLivros() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const ocupado = itens.some(
    (i) => i.etapa === "enviando" || i.etapa === "analisando",
  );

  function atualizar(nome: string, mudanca: Partial<Item>) {
    setItens((atuais) =>
      atuais.map((i) => (i.nome === nome ? { ...i, ...mudanca } : i)),
    );
  }

  const enviarArquivos = useCallback(
    async (arquivos: File[]) => {
      if (arquivos.length === 0) return;
      setItens(arquivos.map((a) => ({ nome: a.name, etapa: "enviando" })));

      for (const arquivo of arquivos) {
        try {
          const corpo = new FormData();
          corpo.append("arquivo", arquivo);

          const resposta = await fetch("/api/livros", {
            method: "POST",
            body: corpo,
          });
          const dados = await resposta.json().catch(() => null);

          if (!resposta.ok) {
            atualizar(arquivo.name, {
              etapa: "erro",
              detalhe: dados?.erro ?? "Falha no envio.",
            });
            continue;
          }

          // PDF só entrega metadados e capa depois de analisado no navegador.
          if (dados.format === "PDF") {
            atualizar(arquivo.name, { etapa: "analisando" });
            try {
              await analisarPdf(dados.id, arquivo, true);
            } catch (e) {
              // Sem capa o livro continua legível; não vale falhar o envio.
              console.error("Falha ao analisar PDF:", e);
            }
          }

          atualizar(arquivo.name, { etapa: "pronto" });
          router.refresh();
        } catch {
          atualizar(arquivo.name, { etapa: "erro", detalhe: "Sem conexão." });
        }
      }

      router.refresh();
      // Some com a lista quando tudo deu certo, mas mantém os erros à vista.
      setTimeout(() => {
        setItens((atuais) => atuais.filter((i) => i.etapa === "erro"));
      }, 2500);
    },
    [router],
  );

  // Arrastar vale na página inteira: a área de soltar só aparece quando há
  // arquivo sendo arrastado, em vez de ocupar o topo da estante o tempo todo.
  useEffect(() => {
    let profundidade = 0;
    /// Arrasto que começou dentro da própria página — uma capa sendo
    /// reordenada, por exemplo. Arquivo vindo do computador não dispara
    /// `dragstart` aqui, então esse sinal separa os dois.
    let interno = false;

    function temArquivo(e: DragEvent) {
      // O Chrome põe "Files" até no arrasto de uma <img> da página; sem o
      // `interno`, reordenar capas mostrava "solte para adicionar".
      return (
        !interno && Array.from(e.dataTransfer?.types ?? []).includes("Files")
      );
    }

    function comecou() {
      interno = true;
    }

    function acabou() {
      interno = false;
    }

    // A capa que muda de seção é recriada pelo React ao cair, e o `dragend`
    // dela pode não chegar: zera também logo depois de qualquer soltura —
    // depois, para esta mesma soltura ainda contar como interna.
    function soltouQualquer() {
      setTimeout(acabou, 0);
    }

    function entrou(e: DragEvent) {
      if (!temArquivo(e)) return;
      profundidade += 1;
      setArrastando(true);
    }

    function saiu(e: DragEvent) {
      if (!temArquivo(e)) return;
      profundidade = Math.max(0, profundidade - 1);
      if (profundidade === 0) setArrastando(false);
    }

    function sobre(e: DragEvent) {
      if (temArquivo(e)) e.preventDefault();
    }

    function soltou(e: DragEvent) {
      if (!temArquivo(e)) return;
      e.preventDefault();
      profundidade = 0;
      setArrastando(false);
      enviarArquivos(Array.from(e.dataTransfer?.files ?? []));
    }

    window.addEventListener("dragstart", comecou);
    window.addEventListener("dragend", acabou);
    window.addEventListener("drop", soltouQualquer, { capture: true });
    window.addEventListener("dragenter", entrou);
    window.addEventListener("dragleave", saiu);
    window.addEventListener("dragover", sobre);
    window.addEventListener("drop", soltou);
    return () => {
      window.removeEventListener("dragstart", comecou);
      window.removeEventListener("dragend", acabou);
      window.removeEventListener("drop", soltouQualquer, { capture: true });
      window.removeEventListener("dragenter", entrou);
      window.removeEventListener("dragleave", saiu);
      window.removeEventListener("dragover", sobre);
      window.removeEventListener("drop", soltou);
    };
  }, [enviarArquivos]);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".epub,.pdf"
        multiple
        hidden
        onChange={(e) => {
          enviarArquivos(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      {/* Só um mais. Botão grande com rótulo ocupava o topo da página sem
          precisar: adicionar livro é raro, ler é o que se faz sempre. */}
      <Button
        variant="ghost"
        size="icon"
        type="button"
        disabled={ocupado}
        onClick={() => inputRef.current?.click()}
        aria-label={ocupado ? "Processando envio" : "Adicionar livros"}
        title="Adicionar livros"
        className={ocupado ? "animate-pulse" : undefined}
      >
        <Plus />
      </Button>

      {arrastando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-papel/92">
          <p className="rounded-lg border border-dashed border-fio-forte bg-papel-cartao px-12 py-9 font-serif text-lg text-tinta">
            Solte para adicionar à biblioteca
          </p>
        </div>
      )}

      {itens.length > 0 && (
        <ul className="fixed right-6 bottom-6 z-40 w-[min(21rem,calc(100vw-3rem))] rounded-lg border border-fio bg-papel-cartao px-4 py-1.5 shadow-[0_12px_28px_-10px_rgba(35,32,26,.3)]">
          {itens.map((item) => (
            <li
              key={item.nome}
              className="t-meta flex justify-between gap-4 border-t border-fio py-2 first:border-t-0"
            >
              <span className="truncate text-tinta">{item.nome}</span>
              <span
                className={
                  item.etapa === "erro"
                    ? "shrink-0 text-perigo"
                    : "shrink-0 text-tinta-3"
                }
              >
                {item.etapa === "enviando" && "enviando…"}
                {item.etapa === "analisando" && "lendo metadados…"}
                {item.etapa === "pronto" && "pronto"}
                {item.etapa === "erro" && (item.detalhe ?? "erro")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
