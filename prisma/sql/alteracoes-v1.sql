BEGIN;

-- 1. ProcessoContratacao: default vazio para objeto (auto-derivado no cadastro direto)
ALTER TABLE "ProcessoContratacao"
  ALTER COLUMN "objeto" SET DEFAULT '';

-- 2. ItemDisputa: suporte a Sede EMSERH, OUTRO (fora do PDT), custeio, quantidade e valores
ALTER TABLE "ItemDisputa"
  ALTER COLUMN "linhaId" DROP NOT NULL;

DROP INDEX IF EXISTS "ItemDisputa_disputaId_linhaId_objeto_key";

ALTER TABLE "ItemDisputa"
  ADD COLUMN IF NOT EXISTS "unidadeId" TEXT,
  ADD COLUMN IF NOT EXISTS "sedeEmserh" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "foraDoPlano" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "custeio" TEXT NOT NULL DEFAULT 'REGULAR',
  ADD COLUMN IF NOT EXISTS "quantidade" DECIMAL(12,4) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "valorPdt" DECIMAL(16,2),
  ADD COLUMN IF NOT EXISTS "valorMapaApuracao" DECIMAL(16,2),
  ADD COLUMN IF NOT EXISTS "valorLicitado" DECIMAL(16,2);

CREATE INDEX IF NOT EXISTS "ItemDisputa_disputaId_idx" ON "ItemDisputa"("disputaId");
CREATE INDEX IF NOT EXISTS "ItemDisputa_unidadeId_idx" ON "ItemDisputa"("unidadeId");

-- Backfill seguro de ItemDisputa existentes vinculados ao PDT
UPDATE "ItemDisputa" AS i
SET
  "unidadeId" = l."unidadeId",
  "custeio" = l."custeio",
  "valorPdt" = COALESCE(i."valorPdt", CAST(l."valorAtual" AS DECIMAL(16,2)))
FROM "LinhaPdt" AS l
WHERE i."linhaId" = l."id"
  AND i."unidadeId" IS NULL;

-- Atualizar FKs de ItemDisputa de forma idempotente
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemDisputa_linhaId_fkey') THEN
    ALTER TABLE "ItemDisputa" DROP CONSTRAINT "ItemDisputa_linhaId_fkey";
  END IF;
  ALTER TABLE "ItemDisputa"
    ADD CONSTRAINT "ItemDisputa_linhaId_fkey"
    FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemDisputa_unidadeId_fkey') THEN
    ALTER TABLE "ItemDisputa"
      ADD CONSTRAINT "ItemDisputa_unidadeId_fkey"
      FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. InstrumentoFornecedor: assinatura opcional e numeroAditivo
ALTER TABLE "InstrumentoFornecedor"
  ALTER COLUMN "assinatura" DROP NOT NULL;

ALTER TABLE "InstrumentoFornecedor"
  ADD COLUMN IF NOT EXISTS "numeroAditivo" TEXT;

-- 4. CoberturaInstrumento: linhaId/valorUnitario opcionais, Sede EMSERH, OUTRO, custeio e valorContrato
ALTER TABLE "CoberturaInstrumento"
  ALTER COLUMN "linhaId" DROP NOT NULL,
  ALTER COLUMN "valorUnitario" DROP NOT NULL;

ALTER TABLE "CoberturaInstrumento"
  ADD COLUMN IF NOT EXISTS "unidadeId" TEXT,
  ADD COLUMN IF NOT EXISTS "sedeEmserh" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "foraDoPlano" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "descricaoObjeto" TEXT,
  ADD COLUMN IF NOT EXISTS "custeio" TEXT NOT NULL DEFAULT 'REGULAR',
  ADD COLUMN IF NOT EXISTS "valorPdt" DECIMAL(16,2),
  ADD COLUMN IF NOT EXISTS "valorContrato" DECIMAL(16,2);

CREATE INDEX IF NOT EXISTS "CoberturaInstrumento_unidadeId_idx" ON "CoberturaInstrumento"("unidadeId");

-- Backfill seguro de CoberturaInstrumento existentes
UPDATE "CoberturaInstrumento" AS c
SET
  "unidadeId" = l."unidadeId",
  "descricaoObjeto" = COALESCE(c."descricaoObjeto", l."descricao"),
  "custeio" = l."custeio",
  "valorPdt" = COALESCE(c."valorPdt", CAST(l."valorAtual" AS DECIMAL(16,2)))
FROM "LinhaPdt" AS l
WHERE c."linhaId" = l."id"
  AND c."unidadeId" IS NULL;

UPDATE "CoberturaInstrumento"
SET "valorContrato" = ROUND("quantidade" * "valorUnitario", 2)
WHERE "valorContrato" IS NULL
  AND "valorUnitario" IS NOT NULL;

-- Atualizar FKs de CoberturaInstrumento de forma idempotente
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoberturaInstrumento_linhaId_fkey') THEN
    ALTER TABLE "CoberturaInstrumento" DROP CONSTRAINT "CoberturaInstrumento_linhaId_fkey";
  END IF;
  ALTER TABLE "CoberturaInstrumento"
    ADD CONSTRAINT "CoberturaInstrumento_linhaId_fkey"
    FOREIGN KEY ("linhaId") REFERENCES "LinhaPdt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoberturaInstrumento_unidadeId_fkey') THEN
    ALTER TABLE "CoberturaInstrumento"
      ADD CONSTRAINT "CoberturaInstrumento_unidadeId_fkey"
      FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Migração de enum de modalidade/tipo de contrato: DISPENSA_LICITACAO -> EMERGENCIAL
UPDATE "ProcessoContratacao"
SET "modalidade" = 'EMERGENCIAL'
WHERE "modalidade" = 'DISPENSA_LICITACAO';

UPDATE "LinhaPdt"
SET "tipoContratoAtual" = 'EMERGENCIAL'
WHERE "tipoContratoAtual" = 'DISPENSA_LICITACAO';

COMMIT;
