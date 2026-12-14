BEGIN;

-- CreateTable
CREATE TABLE "ProcessoContratacao" (
    "id" TEXT NOT NULL,
    "modalidade" TEXT NOT NULL,
    "agrupamento" TEXT NOT NULL,
    "objeto" TEXT NOT NULL,
    "sei" TEXT,
    "legado" BOOLEAN NOT NULL DEFAULT false,
    "dataAbertura" DATE,
    "dataAutorizacao" DATE,
    "origemTentativaId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessoContratacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisputaContratacao" (
    "id" TEXT NOT NULL,
    "processoId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "objeto" TEXT NOT NULL,

    CONSTRAINT "DisputaContratacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemDisputa" (
    "id" TEXT NOT NULL,
    "disputaId" TEXT NOT NULL,
    "linhaId" TEXT NOT NULL,
    "objeto" TEXT NOT NULL,

    CONSTRAINT "ItemDisputa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativaDisputa" (
    "id" TEXT NOT NULL,
    "disputaId" TEXT NOT NULL,
    "rodada" INTEGER NOT NULL,
    "resultado" TEXT NOT NULL DEFAULT 'PENDENTE',
    "data" DATE,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TentativaDisputa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstrumentoFornecedor" (
    "id" TEXT NOT NULL,
    "processoId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "fornecedor" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "assinatura" DATE NOT NULL,
    "inicioVigencia" DATE NOT NULL,
    "fimVigencia" DATE NOT NULL,
    "valorGlobal" DECIMAL(16,2) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstrumentoFornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoberturaInstrumento" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "itemId" TEXT,
    "tentativaId" TEXT,
    "linhaId" TEXT NOT NULL,
    "ordemId" TEXT,
    "base" TEXT NOT NULL,
    "quantidade" DECIMAL(12,4) NOT NULL,
    "valorUnitario" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "CoberturaInstrumento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrdemInstrumento" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "inicio" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrdemInstrumento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtendimentoIndenizatorio" (
    "id" TEXT NOT NULL,
    "processoId" TEXT NOT NULL,
    "linhaId" TEXT NOT NULL,
    "fornecedor" TEXT NOT NULL,
    "quantidade" DECIMAL(12,4) NOT NULL,
    "valorUnitario" DECIMAL(16,2) NOT NULL,
    "inicio" DATE NOT NULL,
    "tipoOrdem" TEXT NOT NULL,
    "numeroOrdem" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtendimentoIndenizatorio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcessoContratacao_sei_idx" ON "ProcessoContratacao"("sei");

-- CreateIndex
CREATE INDEX "ProcessoContratacao_origemTentativaId_idx" ON "ProcessoContratacao"("origemTentativaId");

-- CreateIndex
CREATE INDEX "ProcessoContratacao_archivedAt_idx" ON "ProcessoContratacao"("archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DisputaContratacao_processoId_codigo_key" ON "DisputaContratacao"("processoId", "codigo");

-- CreateIndex
CREATE INDEX "ItemDisputa_linhaId_idx" ON "ItemDisputa"("linhaId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemDisputa_disputaId_linhaId_objeto_key" ON "ItemDisputa"("disputaId", "linhaId", "objeto");

-- CreateIndex
CREATE UNIQUE INDEX "TentativaDisputa_disputaId_rodada_key" ON "TentativaDisputa"("disputaId", "rodada");

-- CreateIndex
CREATE INDEX "InstrumentoFornecedor_processoId_idx" ON "InstrumentoFornecedor"("processoId");

-- CreateIndex
CREATE UNIQUE INDEX "InstrumentoFornecedor_numero_cnpj_key" ON "InstrumentoFornecedor"("numero", "cnpj");

-- CreateIndex
CREATE INDEX "CoberturaInstrumento_contratoId_idx" ON "CoberturaInstrumento"("contratoId");

-- CreateIndex
CREATE INDEX "CoberturaInstrumento_itemId_idx" ON "CoberturaInstrumento"("itemId");

-- CreateIndex
CREATE INDEX "CoberturaInstrumento_tentativaId_idx" ON "CoberturaInstrumento"("tentativaId");

-- CreateIndex
CREATE INDEX "CoberturaInstrumento_linhaId_idx" ON "CoberturaInstrumento"("linhaId");

-- CreateIndex
CREATE INDEX "CoberturaInstrumento_ordemId_idx" ON "CoberturaInstrumento"("ordemId");

-- CreateIndex
CREATE UNIQUE INDEX "OrdemInstrumento_contratoId_tipo_numero_key" ON "OrdemInstrumento"("contratoId", "tipo", "numero");

-- CreateIndex
CREATE INDEX "AtendimentoIndenizatorio_processoId_idx" ON "AtendimentoIndenizatorio"("processoId");

-- CreateIndex
CREATE UNIQUE INDEX "AtendimentoIndenizatorio_linhaId_tipoOrdem_numeroOrdem_key" ON "AtendimentoIndenizatorio"("linhaId", "tipoOrdem", "numeroOrdem");

-- AddForeignKey
ALTER TABLE "ProcessoContratacao" ADD CONSTRAINT "ProcessoContratacao_origemTentativaId_fkey" FOREIGN KEY ("origemTentativaId") REFERENCES "TentativaDisputa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputaContratacao" ADD CONSTRAINT "DisputaContratacao_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "ProcessoContratacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemDisputa" ADD CONSTRAINT "ItemDisputa_disputaId_fkey" FOREIGN KEY ("disputaId") REFERENCES "DisputaContratacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemDisputa" ADD CONSTRAINT "ItemDisputa_linhaId_fkey" FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TentativaDisputa" ADD CONSTRAINT "TentativaDisputa_disputaId_fkey" FOREIGN KEY ("disputaId") REFERENCES "DisputaContratacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstrumentoFornecedor" ADD CONSTRAINT "InstrumentoFornecedor_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "ProcessoContratacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoberturaInstrumento" ADD CONSTRAINT "CoberturaInstrumento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "InstrumentoFornecedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoberturaInstrumento" ADD CONSTRAINT "CoberturaInstrumento_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ItemDisputa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoberturaInstrumento" ADD CONSTRAINT "CoberturaInstrumento_tentativaId_fkey" FOREIGN KEY ("tentativaId") REFERENCES "TentativaDisputa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoberturaInstrumento" ADD CONSTRAINT "CoberturaInstrumento_linhaId_fkey" FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoberturaInstrumento" ADD CONSTRAINT "CoberturaInstrumento_ordemId_fkey" FOREIGN KEY ("ordemId") REFERENCES "OrdemInstrumento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdemInstrumento" ADD CONSTRAINT "OrdemInstrumento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "InstrumentoFornecedor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtendimentoIndenizatorio" ADD CONSTRAINT "AtendimentoIndenizatorio_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "ProcessoContratacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtendimentoIndenizatorio" ADD CONSTRAINT "AtendimentoIndenizatorio_linhaId_fkey" FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
