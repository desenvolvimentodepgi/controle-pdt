import Link from "next/link";
import type { LinhaPdtRecord } from "@/components/unidade/types";
import type { ReferenciaAtendimento } from "@/lib/contratos/consultas";
import { derivarCamposContratuais } from "@/lib/contratos/situacao";
import { hrefAtendimento, labelAtendimento } from "./atendimento";
import { Comparativo, dataLocal } from "./FormFields";

export function camposContratuais(linha: LinhaPdtRecord) {
  return derivarCamposContratuais(linha, linha.contratacao);
}

function Atendimento({
  rotulo,
  atendimento,
}: {
  rotulo?: string;
  atendimento: ReferenciaAtendimento;
}) {
  const href = hrefAtendimento(atendimento);
  const texto = labelAtendimento(atendimento);
  return (
    <div className="space-y-1">
      <p className="text-xs text-slate-700">
        {rotulo ? <>{rotulo} · </> : null}
        <Link href={href} className="font-semibold text-blue-800 hover:underline">
          {texto}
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
      {dados.vigente && <Atendimento atendimento={dados.vigente} />}
      {dados.sucessor && <Atendimento atendimento={dados.sucessor} />}
      {(dados.historico.length > 0 || mostrarRegistroAnterior) && <details className="space-y-2 text-xs">
        <summary className="cursor-pointer font-medium text-slate-700">Histórico de contratação</summary>
        {dados.historico.map((item, index) => <Atendimento key={index} rotulo="Anterior" atendimento={item} />)}
        {mostrarRegistroAnterior && <p>Cadastro anterior no PDT · {anterior}</p>}
      </details>}
    </div>
  );
}
