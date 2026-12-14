// Cria (ou reativa) uma conta de admin com a senha inicial e troca obrigatória no 1º acesso.
// Uso: npm run criar-admin -- email@colegioarena.com.br
// Se a conta já existir, vira admin e volta para a senha inicial.

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { SENHA_INICIAL, gerarHash } from "../src/lib/senha";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Informe o e-mail: npm run criar-admin -- email@colegioarena.com.br");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const senhaHash = await gerarHash(SENHA_INICIAL);
await db.usuario.upsert({
  where: { email },
  create: { email, papel: "admin", senhaHash, senhaTemporaria: true, turmas: [] },
  update: { papel: "admin", senhaHash, senhaTemporaria: true, ativo: true },
});
await db.sessao.deleteMany({ where: { usuario: { email } } });
console.log(`Admin pronto: ${email}. Entre com a senha ${SENHA_INICIAL} e crie uma senha nova no primeiro acesso.`);
await db.$disconnect();
