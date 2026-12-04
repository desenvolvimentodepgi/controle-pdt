"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSessionUser } from "@/components/AppShell";
import { formatCurrencyBRL } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { labels, resultados, rotuloEtapaProcesso } from "@/lib/contratos/domain";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import { ContratoExistente, NovoProcesso } from "./Cadastros";
import { FormAssinatura, FormDisputa, FormIndenizatorio, FormOrdem } from "./DetalheForms";
import {
  botao, botaoSecundario, CaixaErro, Campo, Comparativo, dataLocal, DateField, Escolha, FormAcao, getString,
  jsonApi, Painel, Selo, textoLinha, type LinhaCatalogo,
} from "./FormFields";

const eventos: Record<string, string> = {
  CRIAR_PROCESSO: "Processo cadastrado",
  CADASTRAR_CONTRATO_EXISTENTE: "Contrato existente cadastrado",
  editar: "Objeto editado",
  abrir: "Abertura registrada",
  autorizar: "Dispensa autorizada",
  incluirDisputa: "Disputa cadastrada",
  editarDisputa: "Disputa editada",
  registrarResultado: "Resultado registrado",
  repetir: "Nova tentativa aberta",
  assinar: "Assinatura registrada",
  ordinacao: "Ordem cadastrada",
  indenizatorio: "Atendimento indenizatório cadastrado",
  arquivar: "Registro arquivado",
};

export function ContratosDetalhe({ id }: { id: string }) {
  const endpoint = "/api/contratos/" + id;
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [dados, setDados] = useState<DetalheProcesso>();
  const [linhas, setLinhas] = useState<LinhaCatalogo[]>();
  const [erro, setErro] = useState("");
  const [erroLinhas, setErroLinhas] = useState("");
  const [ciclo, setCiclo] = useState(0);
  const [form, setForm] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    jsonApi<DetalheProcesso>(endpoint, { signal: abort.signal }).then((data) => { setDados(data); setErro(""); })
      .catch((error) => { if (!abort.signal.aborted) setErro(error.message); });
    return () => abort.abort();
  }, [endpoint, ciclo]);

  function abrir(formulario: string, usaLinhas = false) {
    setForm(form === formulario ? null : formulario);
    if (usaLinhas && !linhas) {
      setErroLinhas("");
      jsonApi<LinhaCatalogo[]>("/api/contratos/linhas").then(setLinhas).catch((error) => setErroLinhas(error.message));
    }
  }

  const access = { endpoint, cancelar: () => setForm(null), salvar: () => { setForm(null); setCiclo((v) => v + 1); } };
  const gerenciar = (value: string, label: string, usaLinhas = false) => (
    <button type="button" className={botaoSecundario} onClick={() => abrir(value, usaLinhas)}>{label}</button>
  );

  if (!dados || dados.id !== id) {
    return <div className="space-y-3"><Link href="/contratos" className="text-blue-800 hover:underline">Gestão de Contratos</Link>
      {erro ? <CaixaErro erro={erro} /> : <p role="status" className="text-sm text-slate-600">Carregando processo…</p>}
    </div>;
  }

  const editar = !dados.archivedAt;
  const licitacao = dados.modalidade === "LICITATORIO";
  const assinaveis = dados.disputas.flatMap((disputa) => {
    const [tentativa] = disputa.tentativas;
    return tentativa && (licitacao ? tentativa.resultado === "HOMOLOGADA" : !!dados.dataAutorizacao)
      ? disputa.itens.filter(({ coberturas, linha }) => coberturas.length === 0 && linha.ativa && !linha.archivedAt &&
        linha.unidade.ativa && !linha.unidade.archivedAt)
        .map((item) => ({ ...item, tentativaId: tentativa.id, codigo: disputa.codigo }))
      : [];
  });
  const arquivavel = editar && gerente && dados.contratos.every((c) => !!c.archivedAt) && dados.indenizatorios.length === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="space-y-2">
        <Link href="/contratos" className="text-sm font-semibold text-blue-800 hover:underline">Gestão de Contratos</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">{dados.objeto}</h1>
          <Selo value={dados.etapa} rotulo={rotuloEtapaProcesso(dados.etapa)} />
        </div>
        <p className="text-sm text-slate-700">
          {labels[dados.modalidade]}{licitacao && " · " + labels[dados.agrupamento]}{dados.sei && " · SEI " + dados.sei}
          {dados.dataAbertura && " · Abertura " + dataLocal(dados.dataAbertura)}
          {dados.dataAutorizacao && " · Autorização " + dataLocal(dados.dataAutorizacao)}
        </p>
        {dados.origemTentativa && <Link href={"/contratos/" + dados.origemTentativa.disputa.processoId} className="inline-block text-sm font-medium text-blue-800 hover:underline">
          Processo de origem · {dados.origemTentativa.disputa.codigo} · Rodada {dados.origemTentativa.rodada}
        </Link>}
      </header>

      <CaixaErro erro={erro} />
      <CaixaErro erro={erroLinhas} />

      {editar && <div className="flex flex-wrap gap-2">
        {gerenciar("editar", "Editar objeto")}
        {!dados.legado && !dados.dataAbertura && gerenciar("abrir", licitacao ? "Registrar abertura da licitação" : "Registrar abertura da dispensa")}
        {!licitacao && !!dados.dataAbertura && !dados.dataAutorizacao && gerenciar("autorizar", "Registrar autorização")}
        {arquivavel && gerenciar("arquivar", "Arquivar processo")}
      </div>}

      {form === "editar" && <FormAcao {...access} onSaved={access.salvar} montar={(f) => ({ acao: "editar", objeto: getString(f, "objeto") })}>
        <Campo name="objeto" label="Objeto do processo" defaultValue={dados.objeto} />
      </FormAcao>}
      {form === "arquivar" && <FormAcao {...access} onSaved={access.salvar} label="Confirmar arquivamento"
        montar={(f) => ({ acao: "arquivar", motivo: getString(f, "motivo") })}><Campo name="motivo" label="Motivo do arquivamento" /></FormAcao>}
      {form === "abrir" && <FormAcao {...access} onSaved={access.salvar} label="Registrar abertura"
        montar={(f) => ({ acao: "abrir", sei: getString(f, "sei"), data: getString(f, "data") })}>
        <div className="grid gap-3 sm:grid-cols-2"><Campo name="sei" label="Processo SEI" defaultValue={dados.sei ?? ""} />
          <DateField name="data" label="Data de abertura" prefill /></div>
      </FormAcao>}
      {form === "autorizar" && <FormAcao {...access} onSaved={access.salvar} label="Autorizar dispensa"
        montar={(f) => ({ acao: "autorizar", data: getString(f, "data") })}><DateField name="data" label="Data de autorização" prefill /></FormAcao>}

      {!dados.legado && (
        <Painel titulo={licitacao ? "Itens e lotes" : "Itens da dispensa"}
          actions={editar && (dados.agrupamento !== "LOTE_UNICO" || !dados.disputas.length) && gerenciar("disputa", licitacao ? "Adicionar " + (dados.agrupamento === "POR_ITEM" ? "item" : "lote") : "Adicionar itens", true)}>
          {licitacao && <p className="text-sm text-slate-700">
            {dados.resultados.homologados} homologados · {dados.resultados.fracassados} fracassados · {dados.resultados.pendentes} pendentes
          </p>}
          {form === "disputa" && (linhas ? <FormDisputa {...access} linhas={linhas} agrupamento={dados.agrupamento} />
            : !erroLinhas && <p role="status">Carregando linhas do PDT…</p>)}
          {!dados.disputas.length && <p className="text-sm text-slate-600">Nenhuma disputa cadastrada.</p>}
          {dados.disputas.map((disputa) => {
            const [tentativa] = disputa.tentativas;
            if (!tentativa) return null;
            const podeEditar = editar && disputa.tentativas.length === 1 && tentativa.resultado === "PENDENTE" &&
              disputa.itens.every((item) => item._count.coberturas === 0);
            return (
              <article key={disputa.id} className="space-y-3 rounded-lg border border-slate-200 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-950">{disputa.codigo} · {disputa.objeto}</h3>
                    {licitacao && <Selo value={tentativa.resultado} />}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {podeEditar && gerenciar("disputa:" + disputa.id, "Editar itens", true)}
                    {editar && licitacao && !!dados.dataAbertura && tentativa.resultado === "PENDENTE" &&
                      gerenciar("resultado:" + tentativa.id, "Registrar resultado")}
                    {editar && licitacao && tentativa.resultado === "FRACASSADA" && <>
                      {gerenciar("repetir:" + disputa.id, "Nova tentativa")}
                      {gerenciar("sucessor:" + disputa.id, "Criar processo sucessor")}
                    </>}
                  </div>
                </div>
                <ul className="grid gap-1 text-sm text-slate-700">
                  {disputa.itens.map(({ id, objeto, linha }) => <li key={id}>• {objeto} · <Link
                    href={"/unidades/" + linha.unidade.id} className="text-blue-800 hover:underline">{linha.unidade.nome}{linha.codigoLinha && " · " + linha.codigoLinha}</Link></li>)}
                </ul>
                {licitacao && <ul className="space-y-1 text-xs text-slate-600" aria-label="Histórico de rodadas">
                  {disputa.tentativas.map((r) => <li key={r.id}>
                    Rodada {r.rodada} · {labels[r.resultado]}{r.data && " · " + dataLocal(r.data)}
                    {r.observacao && " · " + r.observacao}
                    {r.sucessores.map((s) => <Link key={s.id} href={"/contratos/" + s.id} className="ml-2 text-blue-800 underline">
                      Sucessor {s.sei || s.objeto}
                    </Link>)}
                  </li>)}
                </ul>}
                {form === "disputa:" + disputa.id && (linhas ? <FormDisputa {...access} disputa={disputa} linhas={linhas} agrupamento={dados.agrupamento} />
                  : !erroLinhas && <p role="status">Carregando linhas do PDT…</p>)}
                {form === "resultado:" + tentativa.id && <FormAcao {...access} onSaved={access.salvar}
                  montar={(f) => ({ acao: "registrarResultado", tentativaId: tentativa.id, resultado: getString(f, "resultado"),
                    data: getString(f, "data"), observacao: getString(f, "observacao") || undefined })}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Escolha name="resultado" label="Resultado" options={resultados} />
                    <DateField name="data" label="Data do resultado" prefill />
                    <Campo name="observacao" label="Observação" required={false} />
                  </div>
                </FormAcao>}
                {form === "repetir:" + disputa.id && <FormAcao {...access} onSaved={access.salvar} label="Abrir nova tentativa"
                  montar={() => ({ acao: "repetir", disputaId: disputa.id })}>
                  <p className="text-sm">A rodada {tentativa.rodada + 1} será criada com resultado pendente.</p>
                </FormAcao>}
                {form === "sucessor:" + disputa.id && <NovoProcesso
                  origem={{ id: tentativa.id, objeto: disputa.objeto, modalidade: dados.modalidade, agrupamento: dados.agrupamento }}
                  salvar={(processoId) => router.push("/contratos/" + processoId)} cancelar={access.cancelar} />}
              </article>
            );
          })}
        </Painel>
      )}

      <Painel titulo="Contratos" actions={editar && (
        dados.legado ? gerenciar("legado", "Adicionar contrato existente", true) :
          !!assinaveis.length && <button className={botao} onClick={() => abrir("assinar")}>Registrar contrato assinado</button>
      )}>
        {form === "assinar" && <FormAssinatura {...access} itens={assinaveis} />}
        {form === "legado" && (linhas ? <ContratoExistente linhas={linhas} processoId={dados.id} salvar={access.salvar} cancelar={access.cancelar} />
          : !erroLinhas && <p role="status">Carregando linhas do PDT…</p>)}
        {!dados.contratos.length && <p className="text-sm text-slate-600">Nenhum contrato cadastrado.</p>}
        {dados.contratos.map((contrato) => (
          <article key={contrato.id} id={"instrumento-" + contrato.id} className="scroll-mt-20 space-y-3 rounded-lg border border-slate-200 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Contrato {contrato.numero} · {contrato.fornecedor}</h3><Selo value={contrato.etapa} /></div>
              <div className="flex flex-wrap gap-2">
                {editar && !contrato.archivedAt && contrato.etapa !== "ENCERRADO" &&
                  contrato.coberturas.some((c) => !c.ordemId) && gerenciar("ordem:" + contrato.id, "Registrar ordem")}
                {editar && gerente && !contrato.archivedAt && contrato.etapa !== "EM_EXECUCAO" &&
                  gerenciar("arquivar:" + contrato.id, "Arquivar contrato")}
              </div>
            </div>
            <p className="text-xs text-slate-700">CNPJ {contrato.cnpj} · Assinatura {dataLocal(contrato.assinatura)} · Vigência {dataLocal(contrato.inicioVigencia)} a {dataLocal(contrato.fimVigencia)} · {formatCurrencyBRL(Number(contrato.valorGlobal))}</p>
            <ul className="divide-y divide-slate-100 rounded-lg bg-slate-50">
              {contrato.comparativos.map((valor) => {
                const cobertura = contrato.coberturas.find((r) => r.linhaId === valor.linhaId)!;
                const ordem = contrato.ordens.find((r) => r.id === cobertura.ordemId);
                return <li key={valor.linhaId} className="space-y-1 p-3">
                  <Link className="text-sm font-medium text-blue-800 hover:underline" href={"/unidades/" + cobertura.linha.unidade.id}>{textoLinha(cobertura.linha)}</Link>
                  <Comparativo valor={valor} />
                  <p className="text-xs text-slate-600">{ordem ? labels[ordem.tipo] + " " + ordem.numero + " · Início " + dataLocal(ordem.inicio) : "Aguardando ordem"}</p>
                </li>;
              })}
            </ul>
            {form === "ordem:" + contrato.id && <FormOrdem {...access} contrato={contrato} />}
            {form === "arquivar:" + contrato.id && <FormAcao {...access} onSaved={access.salvar} label="Confirmar arquivamento"
              montar={(f) => ({ acao: "arquivar", contratoId: contrato.id, motivo: getString(f, "motivo") })}><Campo name="motivo" label="Motivo do arquivamento" /></FormAcao>}
          </article>
        ))}
      </Painel>

      {licitacao && !dados.legado && <Painel titulo="Atendimentos indenizatórios"
        actions={editar && !!dados.dataAbertura && dados.disputas.some((d) => d.itens.some(({ linha }) => linha.custeio === "REGULAR")) &&
          gerenciar("indenizatorio", "Registrar indenizatório")}>
        {form === "indenizatorio" && <FormIndenizatorio {...access} dados={dados} />}
        {!dados.indenizatorios.length && <p className="text-sm text-slate-600">Nenhum atendimento indenizatório cadastrado.</p>}
        {dados.indenizatorios.map((item) => <article key={item.id} id={"indenizatorio-" + item.id} className="scroll-mt-20 space-y-1 rounded-lg border border-slate-200 p-3">
          <h3 className="font-semibold text-slate-900">{item.fornecedor} · {textoLinha(item.linha)}</h3>
          <p className="text-xs text-slate-600">{labels[item.tipoOrdem]} {item.numeroOrdem} · Início {dataLocal(item.inicio)} · Quantidade {String(item.quantidade)} × {formatCurrencyBRL(Number(item.valorUnitario))}</p>
          <Comparativo valor={item.comparativo} />
        </article>)}
      </Painel>}

      {dados.auditoria.length > 0 && (
        <Painel titulo="Histórico de alterações">
          <ul className="divide-y divide-slate-100">
            {dados.auditoria.map((entry) => <li key={entry.id} className="py-2 text-sm text-slate-700">
              <strong>{eventos[entry.action] ?? entry.action}</strong> · {entry.userName} · {dataLocal(entry.createdAt)}
              {entry.motivo && <p className="text-xs">{entry.motivo}</p>}
            </li>)}
          </ul>
        </Painel>
      )}
    </div>
  );
}
