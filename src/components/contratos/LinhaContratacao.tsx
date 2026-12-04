import Link from "next/link";
import type { LinhaPdtRecord } from "@/components/unidade/types";
import type { ReferenciaAtendimento } from "@/lib/contratos/consultas";
import { Comparativo, dataLocal } from "./FormFields";

export function camposContratuais(linha: LinhaPdtRecord) {
  const atendimento = linha.contratacao?.vigente;
  if (atendimento) {
    return {
      statusContratoAtual: "CONTRATO_EM_EXECUCAO", tipoContratoAtual: atendimento.tipo,
      fornecedorNome: atendimento.fornecedor, processoSeiContratacao: atendimento.sei,
    };
  }
  if (linha.contratacao?.historico.length) {
    return {
      statusContratoAtual: linha.contratacao.sucessor ? "CONTRATACAO_EM_ANDAMENTO" : "NAO_CONTRATADO",
      tipoContratoAtual: null, fornecedorNome: null, processoSeiContratacao: null,
    };
  }
  return linha;
}

function Atendimento({ rotulo, atendimento }: { rotulo: string; atendimento: ReferenciaAtendimento }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-slate-700">
        {rotulo} · <Link href={"/contratos/" + atendimento.processoId + (atendimento.ancora ? "#" + atendimento.ancora : "")} className="font-semibold text-blue-800 hover:underline">
          {atendimento.nome}
        </Link>
        {atendimento.ordem && " · Ordem " + atendimento.ordem}
        {atendimento.inicio && " · Início " + dataLocal(atendimento.inicio)}
        {atendimento.fim && " · Até " + dataLocal(atendimento.fim)}
      </p>
      {atendimento.comparativo && <Comparativo valor={atendimento.comparativo} />}
    </div>
  );
}

export function LinhaContratacao({ linha }: { linha: LinhaPdtRecord }) {
  const dados = linha.contratacao;
  if (!dados) return null;
  const anterior = [linha.fornecedorNome, linha.processoSeiContratacao && "SEI " + linha.processoSeiContratacao]
    .filter(Boolean).join(" · ");
  const mostrarRegistroAnterior = !!anterior && (!!dados.vigente || !!dados.historico.length) &&
    ![dados.vigente, ...dados.historico].some((item) => item && item.fornecedor === linha.fornecedorNome && item.sei === linha.processoSeiContratacao);
  return (
    <div className="mt-2 space-y-2 font-normal">
      {dados.vigente && <Atendimento rotulo="Vigente" atendimento={dados.vigente} />}
      {dados.sucessor && <Atendimento rotulo="Sucessor" atendimento={dados.sucessor} />}
      {(dados.historico.length > 0 || mostrarRegistroAnterior) && <details className="space-y-2 text-xs">
        <summary className="cursor-pointer font-medium text-slate-700">Histórico de contratação</summary>
        {dados.historico.map((item, index) => <Atendimento key={index} rotulo="Anterior" atendimento={item} />)}
        {mostrarRegistroAnterior && <p>Cadastro anterior no PDT · {anterior}</p>}
      </details>}
    </div>
  );
}
