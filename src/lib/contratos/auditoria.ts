import { formatCurrencyBRL, formatDateBR, formatQuantityBR } from "@/lib/format";
import { labels } from "./domain";
import { TIPO_FISCAL_LABELS } from "./fiscais";

type AnyRecord = Record<string, unknown>;

function safeParse(json: string | null | undefined): AnyRecord | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as AnyRecord) : null;
  } catch {
    return null;
  }
}

function fmtMoney(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? formatCurrencyBRL(n) : String(v);
}

function fmtQty(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? formatQuantityBR(n) : String(v);
}

function fmtText(v: unknown): string {
  if (v === null || v === undefined || String(v).trim() === "") return "—";
  return String(v);
}

function fmtAgrupamento(v: unknown): string {
  if (!v) return "—";
  const key = String(v);
  if (key === "POR_LOTE") return "Por Lote";
  return labels[key] ?? key;
}

function fmtLote(v: unknown): string {
  if (v === null || v === undefined || v === "") return "Sem lote";
  return `Lote ${v}`;
}

function fmtFiscaisLista(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return "—";
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return "";
      const r = item as AnyRecord;
      const nome = String(r.nomeCompleto ?? r.fiscalId ?? "");
      const tipo = String(r.tipo ?? "");
      const tipoLabel =
        (TIPO_FISCAL_LABELS as Record<string, string>)[tipo] ?? tipo;
      return `${nome} (${tipoLabel})`;
    })
    .filter(Boolean)
    .join(", ");
}

/**
 * Gera lista legível de campos alterados / detalhes de uma entrada de auditoria
 * do módulo de Licitações e Contratos.
 */
export function descreverAlteracoesAuditoria(
  action: string,
  beforeJson: string | null | undefined,
  afterJson: string | null | undefined
): string[] {
  const before = safeParse(beforeJson);
  const after = safeParse(afterJson);
  const linhas: string[] = [];

  if (!after) return linhas;

  switch (action) {
    case "editar": {
      if (before) {
        if (
          after.objeto !== undefined &&
          String(before.objeto ?? "") !== String(after.objeto ?? "")
        ) {
          linhas.push(`Objeto: "${fmtText(before.objeto)}" → "${fmtText(after.objeto)}"`);
        }
        if (
          after.agrupamento !== undefined &&
          String(before.agrupamento ?? "") !== String(after.agrupamento ?? "")
        ) {
          linhas.push(
            `Agrupamento da disputa: ${fmtAgrupamento(before.agrupamento)} → ${fmtAgrupamento(after.agrupamento)}`
          );
        }
        if (
          after.quantidadeLotes !== undefined &&
          before.quantidadeLotes !== after.quantidadeLotes
        ) {
          linhas.push(
            `Quantidade de lotes: ${fmtText(before.quantidadeLotes)} → ${fmtText(after.quantidadeLotes)}`
          );
        }
      } else {
        // Compatibilidade com registros antigos (sem beforeJson)
        const campos: string[] = [];
        if (after.objeto !== undefined) {
          campos.push(`Objeto ("${fmtText(after.objeto)}")`);
        }
        if (after.agrupamento !== undefined) {
          campos.push(`Agrupamento da disputa (${fmtAgrupamento(after.agrupamento)})`);
        }
        if (after.quantidadeLotes !== undefined && after.quantidadeLotes !== null) {
          campos.push(`Quantidade de lotes (${after.quantidadeLotes})`);
        }
        if (campos.length > 0) {
          linhas.push(`Campos editados: ${campos.join(" · ")}`);
        }
      }
      break;
    }

    case "configurarLotes": {
      if (before && before.quantidadeLotes !== after.quantidadeLotes) {
        linhas.push(
          `Quantidade de lotes: ${fmtText(before.quantidadeLotes)} → ${fmtText(after.quantidadeLotes)}`
        );
      } else if (after.quantidadeLotes !== undefined) {
        linhas.push(`Quantidade de lotes: ${after.quantidadeLotes}`);
      }
      const mudancas = Array.isArray(after.mudancasLotes) ? after.mudancasLotes : [];
      for (const m of mudancas) {
        if (!m || typeof m !== "object") continue;
        const r = m as AnyRecord;
        linhas.push(
          `Item ${fmtText(r.codigo)}: ${fmtLote(r.antes)} → ${fmtLote(r.depois)}`
        );
      }
      break;
    }

    case "atualizarValoresItem": {
      const prefixo = after.itemLabel ? `${after.itemLabel} — ` : "";
      if (before) {
        if (
          after.quantidade !== undefined &&
          Number(before.quantidade) !== Number(after.quantidade)
        ) {
          linhas.push(
            `${prefixo}Quantidade: ${fmtQty(before.quantidade)} → ${fmtQty(after.quantidade)}`
          );
        }
        if (
          after.valorMapaApuracao !== undefined &&
          before.valorMapaApuracao !== after.valorMapaApuracao
        ) {
          linhas.push(
            `${prefixo}Valor do Mapa de Apuração: ${fmtMoney(before.valorMapaApuracao)} → ${fmtMoney(after.valorMapaApuracao)}`
          );
        }
        if (
          after.valorUnitarioLicitado !== undefined &&
          before.valorUnitarioLicitado !== after.valorUnitarioLicitado
        ) {
          linhas.push(
            `${prefixo}Valor Unitário Licitado: ${fmtMoney(before.valorUnitarioLicitado)} → ${fmtMoney(after.valorUnitarioLicitado)}`
          );
        }
        if (
          after.valorLicitado !== undefined &&
          before.valorLicitado !== after.valorLicitado
        ) {
          linhas.push(
            `${prefixo}Valor Licitado: ${fmtMoney(before.valorLicitado)} → ${fmtMoney(after.valorLicitado)}`
          );
        }
      } else {
        const campos: string[] = [];
        if (after.quantidade !== undefined) campos.push(`Quantidade: ${fmtQty(after.quantidade)}`);
        if (after.valorMapaApuracao !== undefined) {
          campos.push(`Mapa de Apuração: ${fmtMoney(after.valorMapaApuracao)}`);
        }
        if (after.valorUnitarioLicitado !== undefined) {
          campos.push(`Valor Unitário: ${fmtMoney(after.valorUnitarioLicitado)}`);
        }
        if (after.valorLicitado !== undefined) {
          campos.push(`Valor Licitado: ${fmtMoney(after.valorLicitado)}`);
        }
        if (campos.length > 0) linhas.push(campos.join(" · "));
      }
      break;
    }

    case "editarDisputa": {
      const codigo = fmtText(after.codigo);
      if (before) {
        if (String(before.codigo ?? "") !== String(after.codigo ?? "")) {
          linhas.push(`Código do item: ${fmtText(before.codigo)} → ${codigo}`);
        }
        if (before.loteNumero !== after.loteNumero) {
          linhas.push(`Lote (Item ${codigo}): ${fmtLote(before.loteNumero)} → ${fmtLote(after.loteNumero)}`);
        }
        if (String(before.objeto ?? "") !== String(after.objeto ?? "")) {
          linhas.push(`Item ${codigo} — Objeto: "${fmtText(before.objeto)}" → "${fmtText(after.objeto)}"`);
        }
        if (Number(before.quantidade) !== Number(after.quantidade)) {
          linhas.push(`Item ${codigo} — Quantidade: ${fmtQty(before.quantidade)} → ${fmtQty(after.quantidade)}`);
        }
        if (before.valorMapaApuracao !== after.valorMapaApuracao) {
          linhas.push(
            `Item ${codigo} — Mapa de Apuração: ${fmtMoney(before.valorMapaApuracao)} → ${fmtMoney(after.valorMapaApuracao)}`
          );
        }
        if (before.valorLicitado !== after.valorLicitado) {
          linhas.push(
            `Item ${codigo} — Valor Licitado: ${fmtMoney(before.valorLicitado)} → ${fmtMoney(after.valorLicitado)}`
          );
        }
      } else {
        linhas.push(`Item ${codigo} editado`);
      }
      break;
    }

    case "editarContrato": {
      const contratoTag = after.contratoNumero ? `Contrato ${after.contratoNumero} — ` : "";
      if (before) {
        if (
          after.objeto !== undefined &&
          String(before.objeto ?? "") !== String(after.objeto ?? "")
        ) {
          linhas.push(
            `${contratoTag}Objeto: "${fmtText(before.objeto)}" → "${fmtText(after.objeto)}"`
          );
        }
        if (
          after.seiKitContrato !== undefined &&
          String(before.seiKitContrato ?? "") !== String(after.seiKitContrato ?? "")
        ) {
          linhas.push(
            `${contratoTag}SEI (Kit Contrato): ${fmtText(before.seiKitContrato)} → ${fmtText(after.seiKitContrato)}`
          );
        }
        if (after.fiscaisResumo !== undefined) {
          const antesFiscais = fmtFiscaisLista(before.fiscaisResumo);
          const depoisFiscais = fmtFiscaisLista(after.fiscaisResumo);
          if (antesFiscais !== depoisFiscais) {
            linhas.push(`${contratoTag}Fiscais: ${antesFiscais} → ${depoisFiscais}`);
          }
        }
      } else {
        const campos: string[] = [];
        if (after.objeto !== undefined) campos.push("Objeto do contrato");
        if (after.seiKitContrato !== undefined) campos.push("Processo SEI (Kit Contrato)");
        if (after.fiscais !== undefined) campos.push("Fiscais do contrato");
        if (campos.length > 0) linhas.push(`Campos editados: ${campos.join(", ")}`);
      }
      break;
    }

    case "atualizarValorCobertura": {
      const label = after.coberturaLabel ? `${after.coberturaLabel} — ` : "";
      if (before) {
        if (before.valorUnitario !== after.valorUnitario) {
          linhas.push(
            `${label}Valor unitário: ${fmtMoney(before.valorUnitario)} → ${fmtMoney(after.valorUnitario)}`
          );
        }
        if (before.valorContrato !== after.valorContrato) {
          linhas.push(
            `${label}Valor contratual: ${fmtMoney(before.valorContrato)} → ${fmtMoney(after.valorContrato)}`
          );
        }
      } else {
        linhas.push(
          `Unitário: ${fmtMoney(after.valorUnitario)} · Total: ${fmtMoney(after.valorContrato)}`
        );
      }
      break;
    }

    case "abrir": {
      const partes: string[] = [];
      if (after.sei) partes.push(`SEI ${after.sei}`);
      if (after.data) partes.push(`Data de abertura: ${formatDateBR(String(after.data))}`);
      if (partes.length > 0) linhas.push(partes.join(" · "));
      break;
    }

    case "registrarResultado": {
      const resLabel = labels[String(after.resultado ?? "")] ?? String(after.resultado ?? "");
      const escopo = after.escopoLabel
        ? String(after.escopoLabel)
        : after.loteNumero
          ? `Lote ${after.loteNumero}`
          : "";
      const partes = [
        escopo || null,
        resLabel ? `Resultado: ${resLabel}` : null,
        after.data ? `Data: ${formatDateBR(String(after.data))}` : null,
      ].filter(Boolean);
      if (partes.length > 0) linhas.push(partes.join(" · "));
      if (after.observacao) linhas.push(`Observação: ${after.observacao}`);
      break;
    }

    case "assinar":
    case "CADASTRAR_CONTRATO_EXISTENTE": {
      const contrato = (after.contrato as AnyRecord | undefined) ?? after;
      const partes: string[] = [];
      if (contrato.numero) partes.push(`Contrato ${contrato.numero}`);
      if (contrato.fornecedor) partes.push(String(contrato.fornecedor));
      if (contrato.valorGlobal !== undefined) {
        partes.push(`Valor global: ${fmtMoney(contrato.valorGlobal)}`);
      }
      if (partes.length > 0) linhas.push(partes.join(" · "));
      break;
    }

    case "incluirDisputa": {
      const codigo = after.codigo ? `Item ${after.codigo}` : null;
      const itens = Array.isArray(after.itens) ? after.itens : [];
      const firstObj =
        itens[0] && typeof itens[0] === "object"
          ? (itens[0] as AnyRecord).objeto
          : after.objeto;
      const partes = [
        codigo,
        after.loteNumero ? `Lote ${after.loteNumero}` : null,
        firstObj ? String(firstObj) : null,
      ].filter(Boolean);
      if (partes.length > 0) linhas.push(partes.join(" · "));
      break;
    }

    case "ordinacao": {
      const partes: string[] = [];
      if (after.tipo || after.numero) {
        const tipoLabel = labels[String(after.tipo ?? "")] ?? String(after.tipo ?? "Ordem");
        partes.push(`${tipoLabel} ${fmtText(after.numero)}`);
      }
      if (after.inicio) partes.push(`Início: ${formatDateBR(String(after.inicio))}`);
      if (Array.isArray(after.fiscaisNomes) && after.fiscaisNomes.length > 0) {
        partes.push(`Fiscal(is): ${after.fiscaisNomes.join(", ")}`);
      }
      if (partes.length > 0) linhas.push(partes.join(" · "));
      break;
    }

    case "CRIAR_PROCESSO": {
      const partes: string[] = [];
      if (after.modalidade) partes.push(labels[String(after.modalidade)] ?? String(after.modalidade));
      if (after.agrupamento) partes.push(fmtAgrupamento(after.agrupamento));
      if (after.objeto) partes.push(String(after.objeto));
      if (partes.length > 0) linhas.push(partes.join(" · "));
      break;
    }

    default:
      break;
  }

  return linhas;
}
