BEGIN;

-- 1. InstrumentoFornecedor: objeto e seiKitContrato
ALTER TABLE "InstrumentoFornecedor"
  ADD COLUMN IF NOT EXISTS "objeto" TEXT,
  ADD COLUMN IF NOT EXISTS "seiKitContrato" TEXT;

-- 2. ItemOrdemInstrumento: suporte a múltiplas ordens parciais por cobertura
CREATE TABLE IF NOT EXISTS "ItemOrdemInstrumento" (
  "id" TEXT NOT NULL,
  "ordemId" TEXT NOT NULL,
  "coberturaId" TEXT NOT NULL,
  "quantidade" DECIMAL(12,4) NOT NULL,
  "valorUnitario" DECIMAL(16,2),
  "valorTotal" DECIMAL(16,2),

  CONSTRAINT "ItemOrdemInstrumento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ItemOrdemInstrumento_ordemId_coberturaId_key"
  ON "ItemOrdemInstrumento"("ordemId", "coberturaId");
CREATE INDEX IF NOT EXISTS "ItemOrdemInstrumento_ordemId_idx"
  ON "ItemOrdemInstrumento"("ordemId");
CREATE INDEX IF NOT EXISTS "ItemOrdemInstrumento_coberturaId_idx"
  ON "ItemOrdemInstrumento"("coberturaId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemOrdemInstrumento_ordemId_fkey') THEN
    ALTER TABLE "ItemOrdemInstrumento"
      ADD CONSTRAINT "ItemOrdemInstrumento_ordemId_fkey"
      FOREIGN KEY ("ordemId") REFERENCES "OrdemInstrumento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemOrdemInstrumento_coberturaId_fkey') THEN
    ALTER TABLE "ItemOrdemInstrumento"
      ADD CONSTRAINT "ItemOrdemInstrumento_coberturaId_fkey"
      FOREIGN KEY ("coberturaId") REFERENCES "CoberturaInstrumento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. AditivoInstrumento: aditivos contratuais (prazo, quantidade e valor)
CREATE TABLE IF NOT EXISTS "AditivoInstrumento" (
  "id" TEXT NOT NULL,
  "contratoId" TEXT NOT NULL,
  "numero" TEXT NOT NULL,
  "aditivoPrazo" BOOLEAN NOT NULL DEFAULT false,
  "aditivoQuantidade" BOOLEAN NOT NULL DEFAULT false,
  "aditivoValor" BOOLEAN NOT NULL DEFAULT false,
  "fimVigenciaAnterior" DATE,
  "novoFimVigencia" DATE,
  "valorGlobalAnterior" DECIMAL(16,2),
  "novoValorGlobal" DECIMAL(16,2),
  "motivoValor" TEXT,
  "observacao" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AditivoInstrumento_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AditivoInstrumento_contratoId_idx"
  ON "AditivoInstrumento"("contratoId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AditivoInstrumento_contratoId_fkey') THEN
    ALTER TABLE "AditivoInstrumento"
      ADD CONSTRAINT "AditivoInstrumento_contratoId_fkey"
      FOREIGN KEY ("contratoId") REFERENCES "InstrumentoFornecedor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. ItemAditivoInstrumento: histórico de alterações por item do contrato
CREATE TABLE IF NOT EXISTS "ItemAditivoInstrumento" (
  "id" TEXT NOT NULL,
  "aditivoId" TEXT NOT NULL,
  "coberturaId" TEXT NOT NULL,
  "quantidadeAnterior" DECIMAL(12,4),
  "novaQuantidade" DECIMAL(12,4),
  "valorUnitarioAnterior" DECIMAL(16,2),
  "novoValorUnitario" DECIMAL(16,2),
  "valorContratoAnterior" DECIMAL(16,2),
  "novoValorContrato" DECIMAL(16,2),

  CONSTRAINT "ItemAditivoInstrumento_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ItemAditivoInstrumento_aditivoId_idx"
  ON "ItemAditivoInstrumento"("aditivoId");
CREATE INDEX IF NOT EXISTS "ItemAditivoInstrumento_coberturaId_idx"
  ON "ItemAditivoInstrumento"("coberturaId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemAditivoInstrumento_aditivoId_fkey') THEN
    ALTER TABLE "ItemAditivoInstrumento"
      ADD CONSTRAINT "ItemAditivoInstrumento_aditivoId_fkey"
      FOREIGN KEY ("aditivoId") REFERENCES "AditivoInstrumento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ItemAditivoInstrumento_coberturaId_fkey') THEN
    ALTER TABLE "ItemAditivoInstrumento"
      ADD CONSTRAINT "ItemAditivoInstrumento_coberturaId_fkey"
      FOREIGN KEY ("coberturaId") REFERENCES "CoberturaInstrumento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Backfills seguros e idempotentes
UPDATE "InstrumentoFornecedor" AS i
SET "objeto" = p."objeto"
FROM "ProcessoContratacao" AS p
WHERE i."processoId" = p."id"
  AND i."objeto" IS NULL;

UPDATE "InstrumentoFornecedor" AS i
SET "seiKitContrato" = p."sei"
FROM "ProcessoContratacao" AS p
WHERE i."processoId" = p."id"
  AND p."legado" = true
  AND i."seiKitContrato" IS NULL
  AND p."sei" IS NOT NULL;

UPDATE "CoberturaInstrumento"
SET "valorUnitario" = ROUND("valorContrato" / "quantidade", 2)
WHERE "valorUnitario" IS NULL
  AND "valorContrato" IS NOT NULL
  AND "quantidade" > 0;

UPDATE "CoberturaInstrumento"
SET "valorContrato" = ROUND("quantidade" * "valorUnitario", 2)
WHERE "valorContrato" IS NULL
  AND "valorUnitario" IS NOT NULL;

INSERT INTO "ItemOrdemInstrumento" ("id", "ordemId", "coberturaId", "quantidade", "valorUnitario", "valorTotal")
SELECT
  'io_' || md5(c."ordemId" || ':' || c."id"),
  c."ordemId",
  c."id",
  c."quantidade",
  c."valorUnitario",
  COALESCE(
    c."valorContrato",
    CASE WHEN c."valorUnitario" IS NOT NULL THEN ROUND(c."quantidade" * c."valorUnitario", 2) ELSE NULL END
  )
FROM "CoberturaInstrumento" AS c
WHERE c."ordemId" IS NOT NULL
ON CONFLICT ("ordemId", "coberturaId") DO NOTHING;

COMMIT;
