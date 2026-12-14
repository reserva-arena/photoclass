-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "papel" TEXT NOT NULL DEFAULT 'professora',
    "senhaTemporaria" BOOLEAN NOT NULL DEFAULT true,
    "turmas" TEXT[],
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoAcesso" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sessao" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sessao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativaLogin" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TentativaLogin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Aluno" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "turma" TEXT NOT NULL,
    "segmento" TEXT NOT NULL,
    "capa" BYTEA,
    "totalFotos" INTEGER NOT NULL DEFAULT 0,
    "criadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Aluno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlunoReferencia" (
    "alunoId" TEXT NOT NULL,
    "fotos" TEXT[],
    "fotosAprendidas" TEXT[],

    CONSTRAINT "AlunoReferencia_pkey" PRIMARY KEY ("alunoId")
);

-- CreateTable
CREATE TABLE "Foto" (
    "id" TEXT NOT NULL,
    "alunoId" TEXT,
    "alunoNome" TEXT,
    "turma" TEXT NOT NULL,
    "atividade" TEXT,
    "miniatura" BYTEA,
    "driveFileId" TEXT,
    "driveViewLink" TEXT,
    "drivePastaId" TEXT,
    "grupoFotoId" TEXT,
    "pendente" BOOLEAN NOT NULL DEFAULT false,
    "criadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Foto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PastaTurma" (
    "turma" TEXT NOT NULL,
    "pastaId" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PastaTurma_pkey" PRIMARY KEY ("turma")
);

-- CreateTable
CREATE TABLE "Registro" (
    "id" TEXT NOT NULL,
    "turma" TEXT NOT NULL,
    "alunoId" TEXT NOT NULL,
    "alunoNome" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "nomeArquivo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "driveFileId" TEXT NOT NULL,
    "driveViewLink" TEXT,
    "drivePastaId" TEXT NOT NULL,
    "criadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Registro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Sessao_tokenHash_key" ON "Sessao"("tokenHash");

-- CreateIndex
CREATE INDEX "Sessao_usuarioId_idx" ON "Sessao"("usuarioId");

-- CreateIndex
CREATE INDEX "Sessao_expiraEm_idx" ON "Sessao"("expiraEm");

-- CreateIndex
CREATE INDEX "TentativaLogin_chave_criadaEm_idx" ON "TentativaLogin"("chave", "criadaEm");

-- CreateIndex
CREATE INDEX "Aluno_turma_idx" ON "Aluno"("turma");

-- CreateIndex
CREATE INDEX "Foto_turma_pendente_criadoEm_idx" ON "Foto"("turma", "pendente", "criadoEm");

-- CreateIndex
CREATE INDEX "Foto_turma_alunoId_criadoEm_idx" ON "Foto"("turma", "alunoId", "criadoEm");

-- CreateIndex
CREATE INDEX "Foto_turma_atividade_idx" ON "Foto"("turma", "atividade");

-- CreateIndex
CREATE INDEX "Foto_grupoFotoId_idx" ON "Foto"("grupoFotoId");

-- CreateIndex
CREATE INDEX "Foto_pendente_idx" ON "Foto"("pendente");

-- CreateIndex
CREATE INDEX "Registro_turma_alunoId_criadoEm_idx" ON "Registro"("turma", "alunoId", "criadoEm");

-- AddForeignKey
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlunoReferencia" ADD CONSTRAINT "AlunoReferencia_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Aluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

