// Copia os dados do Firestore (app antigo) para o banco novo (Neon).
//
// Uso:
//   1. Baixe a chave da conta de serviço do Firebase (Console do Firebase > Configurações do
//      projeto > Contas de serviço > Gerar nova chave privada). Guarde FORA do Git.
//   2. No .env: DATABASE_URL / DIRECT_URL do banco novo e FIREBASE_CHAVE="caminho/da/chave.json"
//   3. npm run db:deploy            (cria as tabelas)
//   4. npm run migrar-firestore -- --admin luciano.galdino@colegioarena.com.br
//
// Pode rodar mais de uma vez: o que já foi copiado (mesmo id) é pulado.
// Senhas do Firebase não podem ser copiadas: todo mundo entra com a senha inicial (123456)
// e é obrigado a criar uma nova no primeiro acesso.
// Nada é apagado do Firestore.

import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp, type DocumentData } from "firebase-admin/firestore";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { SENHA_INICIAL, gerarHash } from "../src/lib/senha";
import { segmentoDaTurma } from "../src/lib/turmas";

const args = process.argv.slice(2);
const admins = args.flatMap((a, i) => (args[i - 1] === "--admin" ? [a.trim().toLowerCase()] : []));
const caminhoChave = process.env.FIREBASE_CHAVE;
if (!caminhoChave) {
  console.error('Defina FIREBASE_CHAVE no .env com o caminho do JSON da conta de serviço.');
  process.exit(1);
}
if (admins.length === 0) console.warn("Aviso: nenhum --admin informado. Crie um depois com npm run criar-admin -- email");

initializeApp({ credential: cert(JSON.parse(readFileSync(caminhoChave, "utf8"))) });
const fs = getFirestore();
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL }) });

const data = (v: unknown): Date => (v instanceof Timestamp ? v.toDate() : v instanceof Date ? v : new Date());
const texto = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

function bytes(dataUrl: unknown): Uint8Array<ArrayBuffer> | null {
  if (typeof dataUrl !== "string") return null;
  const m = dataUrl.match(/^data:[\w/+.-]+;base64,(.+)$/);
  return m ? new Uint8Array(Buffer.from(m[1], "base64")) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = { id: string } & Record<string, any>;

async function lerTudo(colecao: string): Promise<Doc[]> {
  const snap = await fs.collection(colecao).get();
  console.log(`  ${colecao}: ${snap.size} documento(s) no Firestore`);
  return snap.docs.map((d) => ({ ...(d.data() as DocumentData), id: d.id }));
}

async function emLotes<T>(itens: T[], tamanho: number, gravar: (lote: T[]) => Promise<{ count: number }>) {
  let gravados = 0;
  for (let i = 0; i < itens.length; i += tamanho) {
    gravados += (await gravar(itens.slice(i, i + tamanho))).count;
    process.stdout.write(`\r    ${Math.min(i + tamanho, itens.length)}/${itens.length}`);
  }
  process.stdout.write("\n");
  return gravados;
}

console.log("Lendo o Firestore...");
const senhaHash = await gerarHash(SENHA_INICIAL);

// ---------- Usuários (professores + admins) ----------
const professores = await lerTudo("professores");
const usuarios = [
  ...admins.map((email) => ({ email, papel: "admin", turmas: [] as string[], criadoEm: new Date() })),
  ...professores
    .filter((p) => !admins.includes(p.id.toLowerCase()))
    .map((p) => ({
      email: p.id.toLowerCase(),
      papel: "professora",
      turmas: Array.isArray(p.turmas) ? p.turmas.map(String) : [],
      criadoEm: data(p.criadoEm),
    })),
];
const nUsuarios = await emLotes(usuarios, 200, (lote) =>
  db.usuario.createMany({
    data: lote.map((u) => ({ ...u, senhaHash, senhaTemporaria: true })),
    skipDuplicates: true,
  }),
);
console.log(`  → ${nUsuarios} usuário(s) novo(s)`);

// ---------- Pastas das turmas ----------
const pastas = await lerTudo("pastasTurma");
const nPastas = await emLotes(pastas.filter((p) => texto(p.pastaId)), 200, (lote) =>
  db.pastaTurma.createMany({ data: lote.map((p) => ({ turma: p.id, pastaId: String(p.pastaId) })), skipDuplicates: true }),
);
console.log(`  → ${nPastas} pasta(s) de turma`);

// ---------- Alunos + referências ----------
const alunos = await lerTudo("alunos");
const referencias = new Map((await lerTudo("alunos_referencia")).map((r) => [r.id, r]));
const nAlunos = await emLotes(alunos, 50, async (lote) => {
  const r = await db.aluno.createMany({
    data: lote.map((a) => {
      const ref = referencias.get(a.id);
      // Cadastros antigos guardavam as fotos direto no aluno ("fotos" ou "foto").
      const fotos: string[] = ref?.fotos?.length ? ref.fotos : a.fotos?.length ? a.fotos : a.foto ? [a.foto] : [];
      return {
        id: a.id,
        nome: String(a.nome ?? "Sem nome"),
        turma: String(a.turma ?? ""),
        segmento: texto(a.segmento) ?? segmentoDaTurma(String(a.turma ?? "")) ?? "desconhecido",
        capa: bytes(a.capa) ?? bytes(fotos[0]),
        totalFotos: Number(a.totalFotos ?? fotos.length) || fotos.length,
        criadoPor: texto(a.criadoPor),
        criadoEm: data(a.criadoEm),
      };
    }),
    skipDuplicates: true,
  });
  await db.alunoReferencia.createMany({
    data: lote.map((a) => {
      const ref = referencias.get(a.id);
      const fotos: string[] = ref?.fotos?.length ? ref.fotos : a.fotos?.length ? a.fotos : a.foto ? [a.foto] : [];
      return { alunoId: a.id, fotos, fotosAprendidas: ref?.fotosAprendidas ?? a.fotosAprendidas ?? [] };
    }),
    skipDuplicates: true,
  });
  return r;
});
console.log(`  → ${nAlunos} aluno(s) novo(s)`);

// ---------- Fotos ----------
const fotos = await lerTudo("fotos");
const nFotos = await emLotes(fotos, 100, (lote) =>
  db.foto.createMany({
    data: lote.map((f) => ({
      id: f.id,
      alunoId: texto(f.alunoId),
      alunoNome: texto(f.alunoNome),
      turma: String(f.turma ?? ""),
      atividade: texto(f.atividade),
      miniatura: bytes(f.foto),
      driveFileId: texto(f.driveFileId),
      driveViewLink: texto(f.driveViewLink),
      drivePastaId: texto(f.drivePastaId),
      grupoFotoId: texto(f.grupoFotoId),
      pendente: f.pendente === true,
      criadoPor: texto(f.criadoPor),
      criadoEm: data(f.criadoEm),
    })),
    skipDuplicates: true,
  }),
);
console.log(`  → ${nFotos} foto(s) nova(s)`);

// ---------- Registros do Aluno ----------
const registros = await lerTudo("portfolio");
const nRegistros = await emLotes(registros.filter((r) => texto(r.driveFileId)), 200, (lote) =>
  db.registro.createMany({
    data: lote.map((r) => ({
      id: r.id,
      turma: String(r.turma ?? ""),
      alunoId: String(r.alunoId ?? ""),
      alunoNome: String(r.alunoNome ?? ""),
      titulo: String(r.titulo ?? "Sem título"),
      nomeArquivo: String(r.nomeArquivo ?? "arquivo"),
      tipo: String(r.tipo ?? "desconhecido"),
      driveFileId: String(r.driveFileId),
      driveViewLink: texto(r.driveViewLink),
      drivePastaId: String(r.drivePastaId ?? ""),
      criadoPor: texto(r.criadoPor),
      criadoEm: data(r.criadoEm),
    })),
    skipDuplicates: true,
  }),
);
console.log(`  → ${nRegistros} registro(s) novo(s)`);

// ---------- Conferência ----------
const [cu, ca, cf, cr] = await Promise.all([db.usuario.count(), db.aluno.count(), db.foto.count(), db.registro.count()]);
console.log(`\nNo banco novo agora: ${cu} usuário(s), ${ca} aluno(s), ${cf} foto(s), ${cr} registro(s).`);
console.log(`Firestore tinha: ${professores.length} professora(s), ${alunos.length} aluno(s), ${fotos.length} foto(s), ${registros.length} registro(s).`);
console.log(`Todos entram com a senha ${SENHA_INICIAL} e criam uma senha nova no primeiro acesso.`);
await db.$disconnect();
