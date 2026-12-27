import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client";

// Em desenvolvimento o hot reload recria módulos; reusar a instância evita
// abrir o banco várias vezes. Mas só enquanto o cliente gerado for o mesmo:
// depois de um `prisma generate` (tabela nova, por exemplo), a instância
// guardada é da classe velha e não conhece o que mudou.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaClasse?: typeof PrismaClient;
};

function criarCliente() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");

  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

const guardado =
  globalForPrisma.prismaClasse === PrismaClient ? globalForPrisma.prisma : undefined;

export const prisma = guardado ?? criarCliente();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaClasse = PrismaClient;
}
