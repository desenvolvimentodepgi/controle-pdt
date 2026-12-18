import type { ReferenciaAtendimento } from "@/lib/contratos/consultas";
import { labels } from "@/lib/contratos/constants";

export function isContratoAtendimento(atendimento: ReferenciaAtendimento): boolean {
  return Boolean(
    atendimento.contratoNumero ||
      atendimento.estagio === "ASSINADO" ||
      atendimento.estagio === "EM_EXECUCAO" ||
      atendimento.rota === "/contratos",
  );
}

export function hrefAtendimento(atendimento: ReferenciaAtendimento): string {
  if (isContratoAtendimento(atendimento)) {
    return (
      "/contratos/" +
      atendimento.processoId +
      (atendimento.ancora ? "#" + atendimento.ancora : "")
    );
  }
  return "/licitacoes/" + atendimento.processoId;
}

export function labelAtendimento(atendimento: ReferenciaAtendimento): string {
  if (isContratoAtendimento(atendimento)) {
    const numero =
      atendimento.contratoNumero?.trim() ||
      atendimento.nome.replace(/^Contrato\s+/i, "").trim();
    return `Contrato: ${numero}`;
  }
  const rotuloModalidade = labels[atendimento.tipo] ?? "Licitação";
  const textoProcesso = atendimento.sei?.trim() || atendimento.nome;
  return `${rotuloModalidade}: ${textoProcesso}`;
}
