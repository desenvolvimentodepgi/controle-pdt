-- Índices compostos e de filtragem adicionados em prisma/schema.prisma para otimização de consultas no PostgreSQL (Neon).
-- Script idempotente: pode ser executado diretamente antes/depois do deploy quando for aplicar as alterações no ambiente online.

CREATE INDEX IF NOT EXISTS "Unidade_contratoGestao_ativa_archivedAt_idx"
  ON "Unidade"("contratoGestao", "ativa", "archivedAt");

CREATE INDEX IF NOT EXISTS "LinhaPdt_unidadeId_ativa_archivedAt_idx"
  ON "LinhaPdt"("unidadeId", "ativa", "archivedAt");

CREATE INDEX IF NOT EXISTS "HistoricoLinhaPdt_unidadeId_dataArquivamento_idx"
  ON "HistoricoLinhaPdt"("unidadeId", "dataArquivamento");

CREATE INDEX IF NOT EXISTS "RevisaoPdt_archivedAt_createdAt_idx"
  ON "RevisaoPdt"("archivedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "ItemRevisaoPdt_revisaoId_archivedAt_idx"
  ON "ItemRevisaoPdt"("revisaoId", "archivedAt");

CREATE INDEX IF NOT EXISTS "ItemRevisaoPdt_unidadeId_archivedAt_idx"
  ON "ItemRevisaoPdt"("unidadeId", "archivedAt");

CREATE INDEX IF NOT EXISTS "AuditLog_entityId_idx"
  ON "AuditLog"("entityId");

CREATE INDEX IF NOT EXISTS "AuditLog_revisaoId_createdAt_idx"
  ON "AuditLog"("revisaoId", "createdAt");

CREATE INDEX IF NOT EXISTS "AuditLog_unidadeId_createdAt_idx"
  ON "AuditLog"("unidadeId", "createdAt");

CREATE INDEX IF NOT EXISTS "FatoRelevanteUnidade_unidadeId_createdAt_idx"
  ON "FatoRelevanteUnidade"("unidadeId", "createdAt");

CREATE INDEX IF NOT EXISTS "ProcessoContratacao_archivedAt_legado_createdAt_idx"
  ON "ProcessoContratacao"("archivedAt", "legado", "createdAt");

CREATE INDEX IF NOT EXISTS "InstrumentoFornecedor_archivedAt_createdAt_idx"
  ON "InstrumentoFornecedor"("archivedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "InstrumentoFornecedor_archivedAt_fimVigencia_idx"
  ON "InstrumentoFornecedor"("archivedAt", "fimVigencia");

CREATE INDEX IF NOT EXISTS "InstrumentoFornecedor_processoId_archivedAt_idx"
  ON "InstrumentoFornecedor"("processoId", "archivedAt");

CREATE INDEX IF NOT EXISTS "OrdemInstrumento_contratoId_inicio_idx"
  ON "OrdemInstrumento"("contratoId", "inicio");

CREATE INDEX IF NOT EXISTS "AtendimentoIndenizatorio_linhaId_archivedAt_inicio_idx"
  ON "AtendimentoIndenizatorio"("linhaId", "archivedAt", "inicio");

CREATE INDEX IF NOT EXISTS "AtendimentoIndenizatorio_processoId_archivedAt_idx"
  ON "AtendimentoIndenizatorio"("processoId", "archivedAt");
