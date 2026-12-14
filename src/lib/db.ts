import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Uma conexão só por processo (evita abrir várias no modo dev).
// O Prisma roda sem binário nativo, pelo driver "pg" (funciona igual na Vercel e nos testes).
const global_ = globalThis as unknown as { prisma?: PrismaClient };

function criar() {
  // O banco local de teste (PGlite) aceita só uma conexão por vez: DB_MAX_CONEXOES=1 no .env.
  const max = Number(process.env.DB_MAX_CONEXOES) || undefined;
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, ...(max ? { max } : {}) });
  return new PrismaClient({ adapter });
}

export const db = global_.prisma ?? criar();

if (process.env.NODE_ENV !== "production") global_.prisma = db;
