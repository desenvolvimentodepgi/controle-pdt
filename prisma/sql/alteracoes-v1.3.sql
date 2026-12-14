BEGIN;

-- 1. InstrumentoFornecedor: modoAlocacao (POR_UNIDADE | POR_LOTE)
ALTER TABLE "InstrumentoFornecedor"
  ADD COLUMN IF NOT EXISTS "modoAlocacao" TEXT NOT NULL DEFAULT 'POR_UNIDADE';

-- 2. LoteInstrumento: lotes de saldo compartilhado em um contrato
CREATE TABLE IF NOT EXISTS "LoteInstrumento" (
  "id" TEXT NOT NULL,
  "contratoId" TEXT NOT NULL,
  "codigo" TEXT NOT NULL,
  "descricao" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LoteInstrumento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LoteInstrumento_contratoId_codigo_key"
  ON "LoteInstrumento"("contratoId", "codigo");
CREATE INDEX IF NOT EXISTS "LoteInstrumento_contratoId_idx"
  ON "LoteInstrumento"("contratoId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LoteInstrumento_contratoId_fkey') THEN
    ALTER TABLE "LoteInstrumento"
      ADD CONSTRAINT "LoteInstrumento_contratoId_fkey"
      FOREIGN KEY ("contratoId") REFERENCES "InstrumentoFornecedor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. LoteUnidadeInstrumento: unidades / linhas PDT elegíveis em cada lote
CREATE TABLE IF NOT EXISTS "LoteUnidadeInstrumento" (
  "id" TEXT NOT NULL,
  "loteId" TEXT NOT NULL,
  "unidadeId" TEXT,
  "linhaId" TEXT,
  "sedeEmserh" BOOLEAN NOT NULL DEFAULT false,
  "foraDoPlano" BOOLEAN NOT NULL DEFAULT false,
  "descricaoObjeto" TEXT,
  "valorPdt" DECIMAL(16,2),

  CONSTRAINT "LoteUnidadeInstrumento_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LoteUnidadeInstrumento_loteId_idx"
  ON "LoteUnidadeInstrumento"("loteId");
CREATE INDEX IF NOT EXISTS "LoteUnidadeInstrumento_unidadeId_idx"
  ON "LoteUnidadeInstrumento"("unidadeId");
CREATE INDEX IF NOT EXISTS "LoteUnidadeInstrumento_linhaId_idx"
  ON "LoteUnidadeInstrumento"("linhaId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LoteUnidadeInstrumento_loteId_fkey') THEN
    ALTER TABLE "LoteUnidadeInstrumento"
      ADD CONSTRAINT "LoteUnidadeInstrumento_loteId_fkey"
      FOREIGN KEY ("loteId") REFERENCES "LoteInstrumento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LoteUnidadeInstrumento_unidadeId_fkey') THEN
    ALTER TABLE "LoteUnidadeInstrumento"
      ADD CONSTRAINT "LoteUnidadeInstrumento_unidadeId_fkey"
      FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LoteUnidadeInstrumento_linhaId_fkey') THEN
    ALTER TABLE "LoteUnidadeInstrumento"
      ADD CONSTRAINT "LoteUnidadeInstrumento_linhaId_fkey"
      FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. CoberturaInstrumento: vínculo opcional ao lote (itens de saldo compartilhado)
ALTER TABLE "CoberturaInstrumento"
  ADD COLUMN IF NOT EXISTS "loteId" TEXT;

CREATE INDEX IF NOT EXISTS "CoberturaInstrumento_loteId_idx"
  ON "CoberturaInstrumento"("loteId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoberturaInstrumento_loteId_fkey') THEN
    ALTER TABLE "CoberturaInstrumento"
      ADD CONSTRAINT "CoberturaInstrumento_loteId_fkey"
      FOREIGN KEY ("loteId") REFERENCES "LoteInstrumento"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. OrdemInstrumento: loteId, loteUnidadeId e justificativaTetoPdt
ALTER TABLE "OrdemInstrumento"
  ADD COLUMN IF NOT EXISTS "loteId" TEXT,
  ADD COLUMN IF NOT EXISTS "loteUnidadeId" TEXT,
  ADD COLUMN IF NOT EXISTS "justificativaTetoPdt" TEXT;

CREATE INDEX IF NOT EXISTS "OrdemInstrumento_loteId_idx"
  ON "OrdemInstrumento"("loteId");
CREATE INDEX IF NOT EXISTS "OrdemInstrumento_loteUnidadeId_idx"
  ON "OrdemInstrumento"("loteUnidadeId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrdemInstrumento_loteId_fkey') THEN
    ALTER TABLE "OrdemInstrumento"
      ADD CONSTRAINT "OrdemInstrumento_loteId_fkey"
      FOREIGN KEY ("loteId") REFERENCES "LoteInstrumento"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrdemInstrumento_loteUnidadeId_fkey') THEN
    ALTER TABLE "OrdemInstrumento"
      ADD CONSTRAINT "OrdemInstrumento_loteUnidadeId_fkey"
      FOREIGN KEY ("loteUnidadeId") REFERENCES "LoteUnidadeInstrumento"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
