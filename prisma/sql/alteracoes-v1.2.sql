BEGIN;

ALTER TABLE "LinhaPdt"
  ALTER COLUMN "statusContratoAtual" SET DEFAULT 'NAO_CONTRATADO';

ALTER TABLE "LinhaPdt"
  ALTER COLUMN "tipoContratoAtual" SET DEFAULT 'NAO_CONTRATADO';

UPDATE "LinhaPdt"
SET "statusContratoAtual" = 'NAO_CONTRATADO'
WHERE "statusContratoAtual" IS NULL
   OR TRIM("statusContratoAtual") = ''
   OR "statusContratoAtual" = 'N_A';

UPDATE "LinhaPdt"
SET "tipoContratoAtual" = 'NAO_CONTRATADO'
WHERE "tipoContratoAtual" IS NULL
   OR TRIM("tipoContratoAtual") = ''
   OR "tipoContratoAtual" = 'N_A';

COMMIT;
