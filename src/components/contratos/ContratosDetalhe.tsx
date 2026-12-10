"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSessionUser } from "@/components/AppShell";
import { formatCurrencyBRL } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import {
  agrupamentos,
  labels,
  modalidadeComDisputa,
  resultados,
  rotuloEtapaProcesso,
} from "@/lib/contratos/domain";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import { ContratoExistente, NovoProcesso } from "./Cadastros";
import {
  FormAssinatura,
  FormDisputa,
  FormOrdem,
  FormValorCobertura,
  FormValoresItem,
} from "./DetalheForms";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  Campo,
  Comparativo,
  CusteioBadge,
  dataLocal,
  DateField,
  Escolha,
  ForaDoPlanoBadge,
  FormAcao,
  formatQuantityBR,
  getString,
  jsonApi,
  Painel,
  SedeEmserhBadge,
  Selo,
  toNumberOrNull,
  type CatalogoContratacao,
} from "./FormFields";

const eventos: Record<string, string> = {
  CRIAR_PROCESSO: "Processo cadastrado",
  CADASTRAR_CONTRATO_EXISTENTE: "Contrato existente cadastrado",
  editar: "Processo editado",
  abrir: "Abertura registrada",
  autorizar: "Processo autorizado",
  incluirDisputa: "Item cadastrado",
  editarDisputa: "Item editado",
  atualizarValoresItem: "Valores do item atualizados",
  atualizarValorCobertura: "Valor contratual atualizado",
  registrarResultado: "Resultado registrado",
  repetir: "Nova tentativa aberta",
  assinar: "Contrato assinado registrado",
  ordinacao: "Ordem cadastrada",
  arquivar: "Registro arquivado",
};

export function ContratosDetalhe({
  id,
  modulo = "contratos",
}: {
  id: string;
  modulo?: "licitacoes" | "contratos";
}) {
  const endpoint = "/api/contratos/" + id;
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [dados, setDados] = useState<DetalheProcesso>();
  const [catalogo, setCatalogo] = useState<CatalogoContratacao>();
  const [erro, setErro] = useState("");
  const [erroCatalogo, setErroCatalogo] = useState("");
  const [ciclo, setCiclo] = useState(0);
  const [form, setForm] = useState<string | null>(null);

  const isLicitacoes = modulo === "licitacoes";
  const rotaVoltar = isLicitacoes ? "/licitacoes" : "/contratos";
  const labelVoltar = isLicitacoes ? "← Gestão de Licitações" : "← Gestão de Contratos";

  useEffect(() => {
    const abort = new AbortController();
    jsonApi<DetalheProcesso>(endpoint, { signal: abort.signal })
      .then((data) => {
        setDados(data);
        setErro("");
      })
      .catch((error) => {
        if (!abort.signal.aborted) setErro(error.message);
      });
    return () => abort.abort();
  }, [endpoint, ciclo]);

  function abrir(formulario: string, usaCatalogo = false) {
    setForm(form === formulario ? null : formulario);
    if (usaCatalogo && !catalogo) {
      setErroCatalogo("");
      jsonApi<CatalogoContratacao>("/api/contratos/linhas")
        .then(setCatalogo)
        .catch((error) => setErroCatalogo(error.message));
    }
  }

  const recarregar = () => setCiclo((v) => v + 1);
  const access = {
    endpoint,
    cancelar: () => setForm(null),
    salvar: () => {
      setForm(null);
      recarregar();
    },
  };
  const gerenciar = (value: string, label: string, usaCatalogo = false, primary = false) => (
    <button
      type="button"
      className={primary ? botao : botaoSecundario}
      onClick={() => abrir(value, usaCatalogo)}
    >
      {label}
    </button>
  );

  if (!dados || dados.id !== id) {
    return (
      <div className="space-y-3">
        <Link href={rotaVoltar} className="text-sm font-semibold text-blue-800 hover:underline">
          {labelVoltar}
        </Link>
        {erro ? (
          <CaixaErro erro={erro} />
        ) : (
          <p role="status" className="text-sm text-slate-600">
            Carregando dados…
          </p>
        )}
      </div>
    );
  }

  const editar = !dados.archivedAt;
  const comDisputa = modalidadeComDisputa(dados.modalidade);

  const assinaveis = dados.disputas.flatMap((disputa) => {
    const [tentativa] = disputa.tentativas;
    const liberado =
      tentativa && (comDisputa ? tentativa.resultado === "HOMOLOGADA" : !!dados.dataAutorizacao);
    if (!liberado) return [];
    return disputa.itens
      .filter((item) => {
        if (item.coberturas.length > 0) return false;
        if (item.linha) {
          return (
            item.linha.ativa &&
            !item.linha.archivedAt &&
            item.linha.unidade.ativa &&
            !item.linha.unidade.archivedAt
          );
        }
        return true;
      })
      .map((item) => ({ ...item, tentativaId: tentativa.id, codigo: disputa.codigo }));
  });

  const arquivavel =
    editar && gerente && dados.contratos.every((c) => !!c.archivedAt) && dados.indenizatorios.length === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={rotaVoltar} className="text-sm font-semibold text-blue-800 hover:underline">
            {labelVoltar}
          </Link>
          {!isLicitacoes && !dados.legado && (
            <Link
              href={"/licitacoes/" + dados.id}
              className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              Ver processo em Gestão de Licitações →
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">{dados.objeto}</h1>
          <Selo value={dados.etapa} rotulo={rotuloEtapaProcesso(dados.etapa)} />
        </div>

        <p className="text-sm text-slate-700">
          {labels[dados.modalidade] ?? dados.modalidade}
          {!dados.legado && comDisputa && " · " + (labels[dados.agrupamento] ?? dados.agrupamento)}
          {dados.sei && " · SEI " + dados.sei}
          {dados.dataAbertura && " · Abertura " + dataLocal(dados.dataAbertura)}
          {dados.dataAutorizacao && " · Autorização " + dataLocal(dados.dataAutorizacao)}
        </p>

        {dados.origemTentativa && (
          <Link
            href={"/licitacoes/" + dados.origemTentativa.disputa.processoId}
            className="inline-block text-sm font-medium text-blue-800 hover:underline"
          >
            Processo de origem · Item {dados.origemTentativa.disputa.codigo} · Rodada{" "}
            {dados.origemTentativa.rodada}
          </Link>
        )}
      </header>

      <CaixaErro erro={erro} />
      <CaixaErro erro={erroCatalogo} />

      {/* Ações do processo */}
      {editar && (
        <div className="flex flex-wrap gap-2">
          {isLicitacoes &&
            !dados.legado &&
            gerenciar("editar", comDisputa ? "Editar objeto / agrupamento" : "Editar objeto")}
          {!isLicitacoes && dados.legado && gerenciar("editar", "Editar descrição")}
          {isLicitacoes &&
            !dados.legado &&
            !dados.dataAbertura &&
            gerenciar("abrir", "Registrar abertura")}
          {isLicitacoes &&
            !dados.legado &&
            !comDisputa &&
            !!dados.dataAbertura &&
            !dados.dataAutorizacao &&
            gerenciar("autorizar", "Registrar autorização")}
          {arquivavel && gerenciar("arquivar", "Arquivar processo")}
        </div>
      )}

      {form === "editar" && (
        <FormAcao
          {...access}
          onSaved={access.salvar}
          montar={(f) => ({
            acao: "editar",
            objeto: getString(f, "objeto"),
            ...(comDisputa && !dados.legado ? { agrupamento: getString(f, "agrupamento") } : {}),
          })}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo name="objeto" label="Objeto do processo" defaultValue={dados.objeto} />
            {comDisputa && !dados.legado && (
              <Escolha
                name="agrupamento"
                label="Agrupamento da disputa"
                options={agrupamentos}
                defaultValue={dados.agrupamento}
              />
            )}
          </div>
        </FormAcao>
      )}

      {form === "arquivar" && (
        <FormAcao
          {...access}
          onSaved={access.salvar}
          label="Confirmar arquivamento"
          montar={(f) => ({ acao: "arquivar", motivo: getString(f, "motivo") })}
        >
          <Campo name="motivo" label="Motivo do arquivamento" />
        </FormAcao>
      )}

      {form === "abrir" && (
        <FormAcao
          {...access}
          onSaved={access.salvar}
          label="Registrar abertura"
          montar={(f) => ({ acao: "abrir", sei: getString(f, "sei"), data: getString(f, "data") })}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo name="sei" label="Processo SEI" defaultValue={dados.sei ?? ""} />
            <DateField name="data" label="Data de abertura" prefill />
          </div>
        </FormAcao>
      )}

      {form === "autorizar" && (
        <FormAcao
          {...access}
          onSaved={access.salvar}
          label="Registrar autorização"
          montar={(f) => ({ acao: "autorizar", data: getString(f, "data") })}
        >
          <DateField name="data" label="Data de autorização" prefill />
        </FormAcao>
      )}

      {/* Painel de Itens do Processo (apenas em Gestão de Licitações para processos não-legado) */}
      {isLicitacoes && !dados.legado && (
        <Painel
          titulo="Itens do processo"
          actions={editar && gerenciar("disputa", "Adicionar Item", true, true)}
        >
          {comDisputa && (
            <p className="text-sm text-slate-700">
              {dados.resultados.homologados} homologados · {dados.resultados.fracassados} fracassados ·{" "}
              {dados.resultados.pendentes} pendentes
            </p>
          )}

          {form === "disputa" &&
            (catalogo ? (
              <FormDisputa
                {...access}
                onItemAdded={recarregar}
                catalogo={catalogo}
                disputasExistentes={dados.disputas}
              />
            ) : (
              !erroCatalogo && (
                <p role="status" className="text-sm text-slate-600">
                  Carregando unidades e itens do PDT…
                </p>
              )
            ))}

          {!dados.disputas.length && (
            <p className="text-sm text-slate-600">
              Nenhum item cadastrado neste processo. Clique em &ldquo;Adicionar Item&rdquo; para começar.
            </p>
          )}

          {dados.disputas.map((disputa) => {
            const [tentativa] = disputa.tentativas;
            if (!tentativa) return null;
            const podeEditar =
              editar &&
              disputa.tentativas.length === 1 &&
              tentativa.resultado === "PENDENTE" &&
              disputa.itens.every((item) => item._count.coberturas === 0);

            return (
              <article
                key={disputa.id}
                className="space-y-3 rounded-lg border border-slate-200 p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-950">Item {disputa.codigo}</h3>
                    {comDisputa && <Selo value={tentativa.resultado} />}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {podeEditar && gerenciar("disputa:" + disputa.id, "Editar item", true)}
                    {editar &&
                      comDisputa &&
                      !!dados.dataAbertura &&
                      tentativa.resultado === "PENDENTE" &&
                      gerenciar("resultado:" + tentativa.id, "Registrar resultado")}
                    {editar && comDisputa && tentativa.resultado === "FRACASSADA" && (
                      <>
                        {gerenciar("repetir:" + disputa.id, "Nova tentativa")}
                        {gerenciar("sucessor:" + disputa.id, "Criar processo sucessor")}
                      </>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70">
                  {disputa.itens.map((item) => {
                    const unidadeId = item.unidade?.id ?? item.linha?.unidade.id ?? null;
                    const unidadeNome = item.unidade?.nome ?? item.linha?.unidade.nome ?? null;
                    const valorPdt = toNumberOrNull(item.valorPdt) ?? item.linha?.valorAtual ?? null;
                    const valorMapa = toNumberOrNull(item.valorMapaApuracao);
                    const valorLicitado = toNumberOrNull(item.valorLicitado);

                    return (
                      <li key={item.id} className="space-y-2 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.sedeEmserh ? (
                                <SedeEmserhBadge />
                              ) : unidadeId && unidadeNome ? (
                                <Link
                                  href={"/unidades/" + unidadeId}
                                  className="text-sm font-semibold text-blue-800 hover:underline"
                                >
                                  {unidadeNome}
                                </Link>
                              ) : null}
                              {item.foraDoPlano && <ForaDoPlanoBadge />}
                              <CusteioBadge custeio={item.custeio} />
                            </div>
                            <p className="text-sm text-slate-900">
                              {item.linha?.codigoLinha ? `${item.linha.codigoLinha} · ` : ""}
                              {item.objeto}
                            </p>
                          </div>

                          {editar && (
                            <button
                              type="button"
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50"
                              onClick={() => abrir("valores:" + item.id)}
                            >
                              Informar / Editar valores
                            </button>
                          )}
                        </div>

                        <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-md bg-white px-2.5 py-1.5 border border-slate-200/80">
                            <span className="block text-[11px] text-slate-500">Quantidade</span>
                            <strong className="text-slate-900">{formatQuantityBR(item.quantidade)}</strong>
                          </div>
                          <div className="rounded-md bg-white px-2.5 py-1.5 border border-slate-200/80">
                            <span className="block text-[11px] text-slate-500">Valor PDT</span>
                            <strong className="text-slate-900">
                              {valorPdt !== null
                                ? formatCurrencyBRL(valorPdt)
                                : item.sedeEmserh
                                  ? "Não aplicável"
                                  : "Não consta no PDT"}
                            </strong>
                          </div>
                          <div className="rounded-md bg-white px-2.5 py-1.5 border border-slate-200/80">
                            <span className="block text-[11px] text-slate-500">Valor Mapa de Apuração</span>
                            <strong className={valorMapa !== null ? "text-slate-900" : "font-normal text-slate-500"}>
                              {valorMapa !== null ? formatCurrencyBRL(valorMapa) : "A preencher"}
                            </strong>
                          </div>
                          <div className="rounded-md bg-white px-2.5 py-1.5 border border-slate-200/80">
                            <span className="block text-[11px] text-slate-500">Valor Licitado</span>
                            <strong className={valorLicitado !== null ? "text-slate-900" : "font-normal text-slate-500"}>
                              {valorLicitado !== null ? formatCurrencyBRL(valorLicitado) : "A preencher"}
                            </strong>
                          </div>
                        </div>

                        {form === "valores:" + item.id && (
                          <FormValoresItem {...access} item={item} />
                        )}
                      </li>
                    );
                  })}
                </ul>

                {comDisputa && (
                  <ul className="space-y-1 text-xs text-slate-600" aria-label="Histórico de rodadas">
                    {disputa.tentativas.map((r) => (
                      <li key={r.id}>
                        Rodada {r.rodada} · {labels[r.resultado] ?? r.resultado}
                        {r.data && " · " + dataLocal(r.data)}
                        {r.observacao && " · " + r.observacao}
                        {r.sucessores.map((s) => (
                          <Link
                            key={s.id}
                            href={"/licitacoes/" + s.id}
                            className="ml-2 text-blue-800 underline"
                          >
                            Processo sucessor: {s.sei || s.objeto}
                          </Link>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}

                {form === "disputa:" + disputa.id &&
                  (catalogo ? (
                    <FormDisputa
                      {...access}
                      disputa={disputa}
                      catalogo={catalogo}
                      disputasExistentes={dados.disputas}
                    />
                  ) : (
                    !erroCatalogo && (
                      <p role="status" className="text-sm text-slate-600">
                        Carregando unidades e itens do PDT…
                      </p>
                    )
                  ))}

                {form === "resultado:" + tentativa.id && (
                  <FormAcao
                    {...access}
                    onSaved={access.salvar}
                    montar={(f) => ({
                      acao: "registrarResultado",
                      tentativaId: tentativa.id,
                      resultado: getString(f, "resultado"),
                      data: getString(f, "data"),
                      observacao: getString(f, "observacao") || undefined,
                    })}
                  >
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Escolha name="resultado" label="Resultado" options={resultados} />
                      <DateField name="data" label="Data do resultado" prefill />
                      <Campo name="observacao" label="Observação" required={false} />
                    </div>
                  </FormAcao>
                )}

                {form === "repetir:" + disputa.id && (
                  <FormAcao
                    {...access}
                    onSaved={access.salvar}
                    label="Abrir nova tentativa"
                    montar={() => ({ acao: "repetir", disputaId: disputa.id })}
                  >
                    <p className="text-sm">
                      A rodada {tentativa.rodada + 1} será criada com resultado pendente.
                    </p>
                  </FormAcao>
                )}

                {form === "sucessor:" + disputa.id && (
                  <NovoProcesso
                    origem={{
                      id: tentativa.id,
                      objeto: disputa.objeto,
                      modalidade: dados.modalidade,
                      agrupamento: dados.agrupamento,
                    }}
                    salvar={(processoId) => router.push("/licitacoes/" + processoId)}
                    cancelar={access.cancelar}
                  />
                )}
              </article>
            );
          })}
        </Painel>
      )}

      {/* Painel de Contratos (Contratos gerados em Licitações / Contratos em Contratos) */}
      <Painel
        titulo={isLicitacoes ? "Contratos gerados" : "Contratos"}
        actions={
          editar &&
          (dados.legado ? (
            gerenciar("legado", "Adicionar contrato existente", true)
          ) : (
            !!assinaveis.length && (
              <button className={botao} onClick={() => abrir("assinar")}>
                Registrar contrato assinado
              </button>
            )
          ))
        }
      >
        {form === "assinar" && <FormAssinatura {...access} itens={assinaveis} />}
        {form === "legado" &&
          (catalogo ? (
            <ContratoExistente
              catalogo={catalogo}
              processoId={dados.id}
              salvar={access.salvar}
              cancelar={access.cancelar}
            />
          ) : (
            !erroCatalogo && (
              <p role="status" className="text-sm text-slate-600">
                Carregando unidades e itens do PDT…
              </p>
            )
          ))}

        {!dados.contratos.length && (
          <p className="text-sm text-slate-600">Nenhum contrato cadastrado.</p>
        )}

        {dados.contratos.map((contrato) => (
          <article
            key={contrato.id}
            id={"instrumento-" + contrato.id}
            className="scroll-mt-20 space-y-3 rounded-lg border border-slate-200 p-3 sm:p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-slate-950">
                  Contrato {contrato.numero}
                  {contrato.numeroAditivo && (
                    <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {contrato.numeroAditivo}
                    </span>
                  )}
                  {" · "}
                  {contrato.fornecedor}
                </h3>
                <Selo value={contrato.etapa} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isLicitacoes && (
                  <Link
                    href={`/contratos/${dados.id}#instrumento-${contrato.id}`}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    Abrir em Gestão de Contratos →
                  </Link>
                )}
                {editar &&
                  !contrato.archivedAt &&
                  contrato.etapa !== "ENCERRADO" &&
                  contrato.coberturas.some((c) => !c.ordemId) &&
                  gerenciar("ordem:" + contrato.id, "Registrar ordem")}
                {editar &&
                  gerente &&
                  !contrato.archivedAt &&
                  contrato.etapa !== "EM_EXECUCAO" &&
                  gerenciar("arquivar:" + contrato.id, "Arquivar contrato")}
              </div>
            </div>

            <p className="text-xs text-slate-700">
              CNPJ {contrato.cnpj}
              {contrato.assinatura && " · Assinatura " + dataLocal(contrato.assinatura)}
              {" · Vigência "}
              {dataLocal(contrato.inicioVigencia)} a {dataLocal(contrato.fimVigencia)}
              {" · Valor global "}
              <strong>{formatCurrencyBRL(Number(contrato.valorGlobal))}</strong>
            </p>

            <ul className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 bg-slate-50">
              {contrato.coberturas.map((cobertura) => {
                const ordem = contrato.ordens.find((r) => r.id === cobertura.ordemId);
                const unidadeId = cobertura.unidade?.id ?? cobertura.linha?.unidade.id ?? null;
                const unidadeNome = cobertura.unidade?.nome ?? cobertura.linha?.unidade.nome ?? null;
                const descricao =
                  cobertura.descricaoObjeto ||
                  cobertura.linha?.descricao ||
                  cobertura.item?.objeto ||
                  "Item contratual";
                const valorPdt = toNumberOrNull(cobertura.valorPdt) ?? cobertura.linha?.valorAtual ?? null;
                const valorContratoDireto = toNumberOrNull(cobertura.valorContrato);
                const valorUnit = toNumberOrNull(cobertura.valorUnitario);
                const qtd = toNumberOrNull(cobertura.quantidade);
                const valorContratoExibido =
                  valorContratoDireto !== null
                    ? valorContratoDireto
                    : valorUnit !== null && qtd !== null
                      ? Math.round(qtd * valorUnit * 100) / 100
                      : null;
                const comparativo = cobertura.linhaId
                  ? contrato.comparativos.find((c) => c.linhaId === cobertura.linhaId) ?? null
                  : null;

                return (
                  <li key={cobertura.id} className="space-y-2 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cobertura.sedeEmserh ? (
                            <SedeEmserhBadge />
                          ) : unidadeId && unidadeNome ? (
                            <Link
                              className="text-sm font-semibold text-blue-800 hover:underline"
                              href={"/unidades/" + unidadeId}
                            >
                              {unidadeNome}
                            </Link>
                          ) : null}
                          {cobertura.foraDoPlano && <ForaDoPlanoBadge />}
                          <CusteioBadge custeio={cobertura.custeio} />
                        </div>
                        <p className="text-sm text-slate-900">
                          {cobertura.linha?.codigoLinha ? `${cobertura.linha.codigoLinha} · ` : ""}
                          {descricao}
                        </p>
                      </div>

                      {editar && !contrato.archivedAt && (
                        <button
                          type="button"
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50"
                          onClick={() => abrir("valorCob:" + cobertura.id)}
                        >
                          Informar / Editar valor
                        </button>
                      )}
                    </div>

                    <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
                      <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="block text-[11px] text-slate-500">Quantidade</span>
                        <strong className="text-slate-900">{formatQuantityBR(cobertura.quantidade)}</strong>
                      </div>
                      <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="block text-[11px] text-slate-500">Valor PDT</span>
                        <strong className="text-slate-900">
                          {valorPdt !== null ? formatCurrencyBRL(valorPdt) : "Não aplicável"}
                        </strong>
                      </div>
                      <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="block text-[11px] text-slate-500">Valor do Contrato</span>
                        <strong
                          className={
                            valorContratoExibido !== null
                              ? "text-slate-900"
                              : "font-normal text-slate-500"
                          }
                        >
                          {valorContratoExibido !== null
                            ? formatCurrencyBRL(valorContratoExibido)
                            : "A preencher"}
                        </strong>
                      </div>
                    </div>

                    {comparativo && <Comparativo valor={comparativo} />}

                    <p className="text-xs text-slate-600">
                      {ordem
                        ? `${labels[ordem.tipo] ?? ordem.tipo} ${ordem.numero} · Início ${dataLocal(ordem.inicio)}`
                        : dados.legado
                          ? "Sem ordem vinculada (vigência automática)"
                          : "Aguardando ordem"}
                    </p>

                    {form === "valorCob:" + cobertura.id && (
                      <FormValorCobertura
                        {...access}
                        contratoId={contrato.id}
                        cobertura={cobertura}
                      />
                    )}
                  </li>
                );
              })}
            </ul>

            {form === "ordem:" + contrato.id && <FormOrdem {...access} contrato={contrato} />}
            {form === "arquivar:" + contrato.id && (
              <FormAcao
                {...access}
                onSaved={access.salvar}
                label="Confirmar arquivamento"
                montar={(f) => ({
                  acao: "arquivar",
                  contratoId: contrato.id,
                  motivo: getString(f, "motivo"),
                })}
              >
                <Campo name="motivo" label="Motivo do arquivamento" />
              </FormAcao>
            )}
          </article>
        ))}
      </Painel>

      {dados.auditoria.length > 0 && (
        <Painel titulo="Histórico de alterações">
          <ul className="divide-y divide-slate-100">
            {dados.auditoria.map((entry) => (
              <li key={entry.id} className="py-2 text-sm text-slate-700">
                <strong>{eventos[entry.action] ?? entry.action}</strong> · {entry.userName} ·{" "}
                {dataLocal(entry.createdAt)}
                {entry.motivo && <p className="text-xs">{entry.motivo}</p>}
              </li>
            ))}
          </ul>
        </Painel>
      )}
    </div>
  );
}
