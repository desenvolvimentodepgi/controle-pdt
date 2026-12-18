import { z } from "zod";
import {
  tiposFiscal,
  TIPO_FISCAL_LABELS,
  formatarUnidadeFiscal,
  ordenarFiscaisContrato,
  validarListaFiscaisContrato,
  type TipoFiscal,
  type FiscalRecord,
  type ContratoFiscalExibicao,
} from "./constants";

export {
  tiposFiscal,
  TIPO_FISCAL_LABELS,
  formatarUnidadeFiscal,
  ordenarFiscaisContrato,
  validarListaFiscaisContrato,
};
export type { TipoFiscal, FiscalRecord, ContratoFiscalExibicao };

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
