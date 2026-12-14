import { db } from "./db";

// Contra adivinhação de senha: 8 erros por e-mail ou 30 por IP em 15 minutos.
const JANELA_MS = 15 * 60 * 1000;
const MAX_POR_EMAIL = 8;
const MAX_POR_IP = 30;

export async function bloqueado(email: string, ip: string): Promise<boolean> {
  const desde = new Date(Date.now() - JANELA_MS);
  const [porEmail, porIp] = await Promise.all([
    db.tentativaLogin.count({ where: { chave: `email:${email}`, criadaEm: { gte: desde } } }),
    db.tentativaLogin.count({ where: { chave: `ip:${ip}`, criadaEm: { gte: desde } } }),
  ]);
  return porEmail >= MAX_POR_EMAIL || porIp >= MAX_POR_IP;
}

export async function registrarErro(email: string, ip: string) {
  await db.tentativaLogin.createMany({ data: [{ chave: `email:${email}` }, { chave: `ip:${ip}` }] });
  // Limpeza leve: apaga registros com mais de um dia.
  await db.tentativaLogin.deleteMany({ where: { criadaEm: { lt: new Date(Date.now() - 86_400_000) } } });
}

export async function limparErros(email: string) {
  await db.tentativaLogin.deleteMany({ where: { chave: `email:${email}` } });
}
