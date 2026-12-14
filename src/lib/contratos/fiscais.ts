import { z } from "zod";

export const tiposFiscal = ["FISCAL_ADMINISTRATIVO", "FISCAL_TECNICO"] as const;
export type TipoFiscal = (typeof tiposFiscal)[number];

export const TIPO_FISCAL_LABELS: Record<TipoFiscal, string> = {
  FISCAL_ADMINISTRATIVO: "Fiscal Administrativo",
  FISCAL_TECNICO: "Fiscal Técnico",
};

export interface FiscalRecord {
  id: string;
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeId: string | null;
  unidadeNome: string;
  sedeEmserh: boolean;
  setorSede: string | null;
  ativo: boolean;
  totalContratos: number;
  createdAt: string;
}

export interface ContratoFiscalExibicao {
  id: string;
  fiscalId: string;
  tipo: TipoFiscal;
  nomeCompleto: string;
  matricula: string;
  cargo: string;
  unidadeNome: string;
  sedeEmserh: boolean;
  setorSede: string | null;
}

export const fiscalInputSchema = z.object({
  nomeCompleto: z.string().trim().min(2, "Informe o nome completo.").max(180),
  matricula: z.string().trim().min(1, "Informe a matrícula.").max(60),
  cargo: z.string().trim().min(2, "Informe o cargo.").max(140),
  sedeEmserh: z.boolean().default(false),
  unidadeId: z
    .union([z.string().trim().min(1).max(100), z.literal("").transform(() => null)])
    .nullable()
    .optional(),
  setorSede: z
    .union([z.string().trim().max(120), z.literal("").transform(() => null)])
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : null)),
  ativo: z.boolean().optional(),
});

export function formatarUnidadeFiscal(fiscal: {
  sedeEmserh: boolean;
  setorSede?: string | null;
  unidade?: { nome: string } | null;
}): string {
  if (fiscal.sedeEmserh) {
    const setor = fiscal.setorSede?.trim();
    return setor ? `Sede EMSERH — ${setor}` : "Sede EMSERH";
  }
  return fiscal.unidade?.nome ?? "Não informada";
}

/**
 * Ordenação oficial:
 * 1) Fiscal Administrativo em ordem alfabética por Nome Completo
 * 2) Fiscal Técnico em ordem alfabética por Nome Completo
 */
export function ordenarFiscaisContrato<T extends { tipo: string; nomeCompleto: string }>(
  fiscais: T[]
): T[] {
  const peso = (tipo: string) => (tipo === "FISCAL_ADMINISTRATIVO" ? 0 : 1);
  return [...fiscais].sort((a, b) => {
    const diff = peso(a.tipo) - peso(b.tipo);
    if (diff !== 0) return diff;
    return a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR", {
      sensitivity: "base",
    });
  });
}

export function validarListaFiscaisContrato(
  fiscais: Array<{ fiscalId: string; tipo: string }>
): string | null {
  if (!fiscais.length) {
    return "Informe os fiscais do contrato (obrigatório ao menos 1 Fiscal Administrativo e 1 Fiscal Técnico).";
  }
  const vistos = new Set<string>();
  let temAdmin = false;
  let temTecnico = false;
  for (const item of fiscais) {
    if (!item.fiscalId) return "Selecione um fiscal válido.";
    if (vistos.has(item.fiscalId)) {
      return "O mesmo funcionário não pode ser adicionado duas vezes como fiscal do mesmo contrato.";
    }
    vistos.add(item.fiscalId);
    if (item.tipo === "FISCAL_ADMINISTRATIVO") temAdmin = true;
    if (item.tipo === "FISCAL_TECNICO") temTecnico = true;
  }
  if (!temAdmin || !temTecnico) {
    return "É obrigatório informar pelo menos 1 Fiscal Administrativo e 1 Fiscal Técnico.";
  }
  return null;
}
