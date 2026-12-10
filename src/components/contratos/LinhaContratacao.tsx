import Link from "next/link";
import type { LinhaPdtRecord } from "@/components/unidade/types";
import type { ReferenciaAtendimento } from "@/lib/contratos/consultas";
import { labels } from "@/lib/contratos/domain";
import { derivarCamposContratuais } from "@/lib/contratos/situacao";
import { Comparativo, dataLocal } from "./FormFields";

export function camposContratuais(linha: LinhaPdtRecord) {
  return derivarCamposContratuais(linha, linha.contratacao);
}

function hrefAtendimento(atendimento: ReferenciaAtendimento) {
  const base = atendimento.rota ?? (atendimento.ancora ? "/contratos" : "/licitacoes");
  return base + "/" + atendimento.processoId + (atendimento.ancora ? "#" + atendimento.ancora : "");
}

function Atendimento({
  rotulo,
  atendimento,
  formatoProcesso = false,
}: {
  rotulo?: string;
  atendimento: ReferenciaAtendimento;
  formatoProcesso?: boolean;
}) {
  const href = hrefAtendimento(atendimento);
  const rotuloModalidade = labels[atendimento.tipo] ?? "Licitação";
  const textoProcesso = atendimento.sei?.trim() || atendimento.nome;
  return (
    <div className="space-y-1">
      <p className="text-xs text-slate-700">
        {formatoProcesso ? (
          <Link href={href} className="font-semibold text-blue-800 hover:underline">
            {rotuloModalidade}: {textoProcesso}
          </Link>
        ) : (
          <>
            {rotulo} · <Link href={href} className="font-semibold text-blue-800 hover:underline">
              {atendimento.nome}
            </Link>
          </>
        )}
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
      {dados.sucessor && <Atendimento atendimento={dados.sucessor} formatoProcesso />}
      {(dados.historico.length > 0 || mostrarRegistroAnterior) && <details className="space-y-2 text-xs">
        <summary className="cursor-pointer font-medium text-slate-700">Histórico de contratação</summary>
        {dados.historico.map((item, index) => <Atendimento key={index} rotulo="Anterior" atendimento={item} />)}
        {mostrarRegistroAnterior && <p>Cadastro anterior no PDT · {anterior}</p>}
      </details>}
    </div>
  );
}
