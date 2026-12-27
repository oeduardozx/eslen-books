export type Progresso = {
  location?: string | null;
  percent?: number;
  totalPages?: number;
};

/// Progresso é conveniência: se a gravação falhar, a leitura não para.
export async function salvarProgresso(id: string, dados: Progresso) {
  try {
    await fetch(`/api/livros/${id}/progresso`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
  } catch {
    // silencioso de propósito
  }
}
