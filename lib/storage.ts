import path from "node:path";

/// Arquivos ficam fora de public/ para só serem servidos por rota da aplicação.
export const STORAGE_DIR =
  process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage");

export const CAPAS_DIR = path.join(STORAGE_DIR, "capas");

export function resolveStoredFile(filePath: string) {
  const full = path.resolve(STORAGE_DIR, filePath);
  // Barra filePath malicioso ("../../..") que escape da pasta de storage.
  if (full !== STORAGE_DIR && !full.startsWith(STORAGE_DIR + path.sep)) {
    throw new Error("Caminho de arquivo inválido");
  }
  return full;
}
