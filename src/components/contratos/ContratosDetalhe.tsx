"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, History } from "lucide-react";
import { useSessionUser } from "@/components/AppShell";
import { formatCurrencyBRL, formatDateTimeBR } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import {
  agrupamentos,
  labels,
  modalidadeComDisputa,
  rotuloEtapaProcesso,
  TIPO_FISCAL_LABELS,
} from "@/lib/contratos/constants";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import { fetchCatalogoContratacao, getCachedCatalogoContratacao } from "./catalogoCache";
import type { ResultadoAlvo } from "./ModalRegistrarResultado";

const ContratoExistente = dynamic(
  () => import("./Cadastros").then((m) => m.ContratoExistente),
  { ssr: false }
);
const NovoProcesso = dynamic(
  () => import("./Cadastros").then((m) => m.NovoProcesso),
  { ssr: false }
);
const FormAditivo = dynamic(
  () => import("./DetalheForms").then((m) => m.FormAditivo),
  { ssr: false }
);
const FormAssinatura = dynamic(
  () => import("./DetalheForms").then((m) => m.FormAssinatura),
  { ssr: false }
);
const FormConfigurarLotes = dynamic(
  () => import("./DetalheForms").then((m) => m.FormConfigurarLotes),
  { ssr: false }
);
const FormDisputa = dynamic(
  () => import("./DetalheForms").then((m) => m.FormDisputa),
  { ssr: false }
);
const FormEditarContrato = dynamic(
  () => import("./DetalheForms").then((m) => m.FormEditarContrato),
  { ssr: false }
);
const FormUnidadesLote = dynamic(
  () => import("./DetalheForms").then((m) => m.FormUnidadesLote),
  { ssr: false }
);
const FormValoresItem = dynamic(
  () => import("./DetalheForms").then((m) => m.FormValoresItem),
  { ssr: false }
);
const ModalRegistrarOrdem = dynamic(
  () => import("./ModalRegistrarOrdem").then((m) => m.ModalRegistrarOrdem),
  { ssr: false }
);
const ModalRegistrarResultado = dynamic(
  () => import("./ModalRegistrarResultado").then((m) => m.ModalRegistrarResultado),
  { ssr: false }
);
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
  PorLoteBadge,
  round2,
  SedeEmserhBadge,
  Selo,
  toNumberOrNull,
  type CatalogoContratacao,
} from "./FormFields";

const eventos: Record<string, string> = {
  CRIAR_PROCESSO: "Processo cadastrado",
  CADASTRAR_CONTRATO_EXISTENTE: "Contrato existente cadastrado",
  editar: "Processo editado",
  configurarLotes: "Lotes configurados",
  editarContrato: "Contrato editado",
  abrir: "Abertura registrada",
  autorizar: "Processo autorizado",
  incluirDisputa: "Item cadastrado",
  editarDisputa: "Item editado",
  atualizarValoresItem: "Valores / quantidade do item atualizados",
  atualizarValorCobertura: "Valor contratual atualizado",
  atualizarUnidadesLote: "Unidades do lote atualizadas",
  registrarResultado: "Resultado registrado",
  repetir: "Nova tentativa aberta",
  assinar: "Contrato assinado registrado",
  ordinacao: "Ordem cadastrada",
  aditivo: "Aditivo contratual registrado",
  arquivar: "Registro arquivado",
};

function FormEditarProcesso({
  endpoint,
  salvar,
  cancelar,
  dados,
  comDisputa,
}: {
  endpoint: string;
  salvar: () => void;
  cancelar: () => void;
  dados: DetalheProcesso;
  comDisputa: boolean;
}) {
  const aberto = !!dados.dataAbertura;
  const [agrup, setAgrup] = useState(dados.agrupamento);

  return (
    <FormAcao
      endpoint={endpoint}
      cancelar={cancelar}
      onSaved={salvar}
      montar={(f) => {
        const payload: Record<string, unknown> = { acao: "editar" };
        if (!aberto) {
          payload.objeto = getString(f, "objeto");
        }
        if (comDisputa && !dados.legado) {
          payload.agrupamento = agrup;
          if (agrup === "POR_LOTE") {
            const qtdRaw = getString(f, "quantidadeLotes");
            if (qtdRaw) payload.quantidadeLotes = Number(qtdRaw);
          }
        }
        return payload;
      }}
    >
      {aberto && (
        <p className="text-xs font-medium text-amber-900 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
          Processo já aberto: apenas o <strong>Agrupamento da disputa</strong> (e a configuração de lotes) pode ser alterado neste painel.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {!aberto && (
          <Campo name="objeto" label="Objeto do processo" defaultValue={dados.objeto} />
        )}
        {comDisputa && !dados.legado && (
          <Escolha
            name="agrupamento"
            label="Agrupamento da disputa"
            options={agrupamentos}
            value={agrup}
            onChange={setAgrup}
          />
        )}
        {comDisputa && !dados.legado && agrup === "POR_LOTE" && (
          <Campo
            name="quantidadeLotes"
            label="Quantidade de lotes"
            type="number"
            min={1}
            step={1}
            defaultValue={dados.quantidadeLotes ?? 2}
          />
        )}
      </div>
    </FormAcao>
  );
}

export function ContratosDetalhe({
  id,
  modulo = "contratos",
  initialData,
}: {
  id: string;
  modulo?: "licitacoes" | "contratos";
  initialData?: DetalheProcesso;
}) {
  const endpoint = "/api/contratos/" + id;
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [dados, setDados] = useState<DetalheProcesso | undefined>(initialData);
  const [catalogo, setCatalogo] = useState<CatalogoContratacao | undefined>(() =>
    getCachedCatalogoContratacao(),
  );
  const [erro, setErro] = useState("");
  const [erroCatalogo, setErroCatalogo] = useState("");
  const [ciclo, setCiclo] = useState(0);
  const [form, setForm] = useState<string | null>(null);
  const [resultadoModal, setResultadoModal] = useState<ResultadoAlvo | null>(null);
  const [ordemModalContratoId, setOrdemModalContratoId] = useState<string | null>(null);
  const [historicoExpandido, setHistoricoExpandido] = useState(false);

  const isLicitacoes = modulo === "licitacoes";
  const rotaVoltar = isLicitacoes ? "/licitacoes" : "/contratos";
  const labelVoltar = isLicitacoes ? "← Gestão de Licitações" : "← Gestão de Contratos";

  useEffect(() => {
    if (ciclo === 0 && initialData && initialData.id === id) {
      return;
    }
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
  }, [endpoint, ciclo, id, initialData]);

  function abrirModalOrdem(contratoId: string) {
    setForm(null);
    setOrdemModalContratoId(contratoId);
    if (!catalogo) {
      setErroCatalogo("");
      fetchCatalogoContratacao()
        .then(setCatalogo)
        .catch((error) => setErroCatalogo(error.message));
    }
  }

  function abrir(formulario: string, usaCatalogo = false) {
    setForm(form === formulario ? null : formulario);
    if (usaCatalogo && !catalogo) {
      setErroCatalogo("");
      fetchCatalogoContratacao()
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

  const comDisputa = dados && dados.id === id ? modalidadeComDisputa(dados.modalidade) : false;

  const disputasPendentes = useMemo(
    () =>
      dados && dados.id === id
        ? dados.disputas.filter((d) => d.tentativas[0]?.resultado === "PENDENTE")
        : [],
    [dados, id],
  );
  const disputasFracassadas = useMemo(
    () =>
      dados && dados.id === id
        ? dados.disputas.filter((d) => d.tentativas[0]?.resultado === "FRACASSADA")
        : [],
    [dados, id],
  );
  const assinaveis = useMemo(() => {
    if (!dados || dados.id !== id) return [];
    return dados.disputas.flatMap((disputa) => {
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
        .map((item) => ({
          ...item,
          tentativaId: tentativa.id,
          codigo: disputa.codigo,
          loteNumero: disputa.loteNumero,
        }));
    });
  }, [dados, id, comDisputa]);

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

  const processoAtual = dados;
  const editar = !processoAtual.archivedAt;
  const aberto = !!processoAtual.dataAbertura;
  const isPorLote = comDisputa && processoAtual.agrupamento === "POR_LOTE";
  const isLoteUnico = comDisputa && processoAtual.agrupamento === "LOTE_UNICO";
  const isPorItem = comDisputa && processoAtual.agrupamento === "POR_ITEM";

  function abrirModalResultadoDisputas(
    disputasAlvo: DetalheProcesso["disputas"],
    titulo: string,
    subtitulo?: string,
    loteNumero?: number,
  ) {
    const pendentes = disputasAlvo.filter((d) => d.tentativas[0]?.resultado === "PENDENTE");
    if (pendentes.length === 0) return;
    setForm(null);
    setResultadoModal({
      titulo,
      subtitulo,
      loteNumero,
      tentativaIds: pendentes.map((d) => d.tentativas[0]!.id),
      itens: pendentes.flatMap((d) =>
        d.itens.map((item) => ({ disputaCodigo: d.codigo, item })),
      ),
    });
  }

  function renderDisputaCard(disputa: DetalheProcesso["disputas"][number]) {
    const [tentativa] = disputa.tentativas;
    if (!tentativa) return null;
    const podeEditarEstrutura =
      editar &&
      !aberto &&
      disputa.tentativas.length === 1 &&
      tentativa.resultado === "PENDENTE" &&
      disputa.itens.every((item) => item._count.coberturas === 0);

    return (
      <article
        key={disputa.id}
        className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-slate-950">Item {disputa.codigo}</h3>
            {isPorLote && disputa.loteNumero && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                Lote {disputa.loteNumero}
              </span>
            )}
            {comDisputa && <Selo value={tentativa.resultado} />}
          </div>
          <div className="flex flex-wrap gap-2">
            {podeEditarEstrutura && gerenciar("disputa:" + disputa.id, "Editar item", true)}
            {editar &&
              isPorItem &&
              aberto &&
              tentativa.resultado === "PENDENTE" && (
                <button
                  type="button"
                  className={botao}
                  onClick={() =>
                    abrirModalResultadoDisputas(
                      [disputa],
                      `Registrar resultado — Item ${disputa.codigo}`,
                      disputa.objeto,
                    )
                  }
                >
                  Registrar resultado
                </button>
              )}
            {editar && isPorItem && tentativa.resultado === "FRACASSADA" && (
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
            const valorUnitLic = toNumberOrNull(item.valorUnitarioLicitado);
            const valorLicitado = toNumberOrNull(item.valorLicitado);
            const isInvest = item.custeio === "INVESTIMENTO";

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
                      Editar qtd / valores
                    </button>
                  )}
                </div>

                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                    <span className="block text-[11px] text-slate-500">Quantidade</span>
                    <strong className="text-slate-900">{formatQuantityBR(item.quantidade)}</strong>
                  </div>
                  <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                    <span className="block text-[11px] text-slate-500">Valor PDT</span>
                    <strong className="text-slate-900">
                      {valorPdt !== null
                        ? formatCurrencyBRL(valorPdt)
                        : item.sedeEmserh
                          ? "Não aplicável"
                          : "Não consta no PDT"}
                    </strong>
                  </div>
                  <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                    <span className="block text-[11px] text-slate-500">Valor Mapa de Apuração</span>
                    <strong className={valorMapa !== null ? "text-slate-900" : "font-normal text-slate-500"}>
                      {valorMapa !== null ? formatCurrencyBRL(valorMapa) : "A preencher"}
                    </strong>
                  </div>
                  <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                    <span className="block text-[11px] text-slate-500">Valor Unitário Licitado</span>
                    <strong className={valorUnitLic !== null ? "text-slate-900" : "font-normal text-slate-500"}>
                      {valorUnitLic !== null ? formatCurrencyBRL(valorUnitLic) : "A preencher"}
                    </strong>
                  </div>
                  <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                    <span className="block text-[11px] text-slate-500">
                      {isInvest ? "Valor Licitado (Total)" : "Valor Licitado (Mensal)"}
                    </span>
                    <strong className={valorLicitado !== null ? "text-slate-900" : "font-normal text-slate-500"}>
                      {valorLicitado !== null ? formatCurrencyBRL(valorLicitado) : "A preencher"}
                    </strong>
                  </div>
                </div>

                {form === "valores:" + item.id && <FormValoresItem {...access} item={item} />}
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
              disputasExistentes={processoAtual.disputas}
              agrupamento={processoAtual.agrupamento}
              quantidadeLotes={processoAtual.quantidadeLotes}
            />
          ) : (
            !erroCatalogo && (
              <p role="status" className="text-sm text-slate-600">
                Carregando unidades e itens do PDT…
              </p>
            )
          ))}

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
              modalidade: processoAtual.modalidade,
              agrupamento: processoAtual.agrupamento,
            }}
            salvar={(processoId) => router.push("/licitacoes/" + processoId)}
            cancelar={access.cancelar}
          />
        )}
      </article>
    );
  }

  const arquivavel =
    editar && gerente && dados.contratos.every((c) => !!c.archivedAt) && dados.indenizatorios.length === 0;

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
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
          {!dados.legado && comDisputa && (
            <>
              {" · "}
              {labels[dados.agrupamento] ?? dados.agrupamento}
              {isPorLote && dados.quantidadeLotes ? ` (${dados.quantidadeLotes} lotes)` : ""}
            </>
          )}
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
            (!aberto
              ? gerenciar("editar", comDisputa ? "Editar objeto / agrupamento" : "Editar objeto")
              : comDisputa
                ? gerenciar("editar", "Editar agrupamento")
                : null)}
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
        <FormEditarProcesso
          endpoint={endpoint}
          salvar={access.salvar}
          cancelar={access.cancelar}
          dados={dados}
          comDisputa={comDisputa}
        />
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
          actions={
            editar && (
              <div className="flex flex-wrap items-center gap-2">
                {isPorLote && gerenciar("configurarLotes", "Configurar lotes")}
                {isLoteUnico && aberto && disputasPendentes.length > 0 && (
                  <button
                    type="button"
                    className={botao}
                    onClick={() =>
                      abrirModalResultadoDisputas(
                        disputasPendentes,
                        "Registrar resultado — Lote único",
                        `Um único registro para todas as ${disputasPendentes.length} linhas pendentes do processo.`,
                      )
                    }
                  >
                    Registrar resultado (Lote Único)
                  </button>
                )}
                {isLoteUnico &&
                  aberto &&
                  disputasPendentes.length === 0 &&
                  disputasFracassadas.length > 0 &&
                  gerenciar("repetirLoteUnico", "Nova tentativa (Lote Único)")}
                {!aberto && gerenciar("disputa", "Adicionar Item", true, true)}
              </div>
            )
          }
        >
          {comDisputa && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
              <p>
                {dados.resultados.homologados} homologados · {dados.resultados.fracassados}{" "}
                fracassados · {dados.resultados.pendentes} pendentes
              </p>
              {aberto && (
                <span className="text-xs text-slate-500">
                  Processo aberto: edição restrita a Agrupamento, Quantidade, Mapa de Apuração e Valor Licitado.
                </span>
              )}
            </div>
          )}

          {form === "configurarLotes" && isPorLote && (
            <FormConfigurarLotes
              {...access}
              disputas={dados.disputas}
              quantidadeLotesInicial={dados.quantidadeLotes}
            />
          )}

          {form === "repetirLoteUnico" && disputasFracassadas.length > 0 && (
            <FormAcao
              {...access}
              onSaved={access.salvar}
              label="Abrir nova tentativa (Lote Único)"
              montar={() => ({
                acao: "repetir",
                disputaIds: disputasFracassadas.map((d) => d.id),
              })}
            >
              <p className="text-sm">
                Será aberta uma nova rodada pendente para todos os {disputasFracassadas.length} itens fracassados do Lote Único.
              </p>
            </FormAcao>
          )}

          {form === "disputa" &&
            !aberto &&
            (catalogo ? (
              <FormDisputa
                {...access}
                onItemAdded={recarregar}
                catalogo={catalogo}
                disputasExistentes={dados.disputas}
                agrupamento={dados.agrupamento}
                quantidadeLotes={dados.quantidadeLotes}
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
              {aberto
                ? "Nenhum item cadastrado neste processo."
                : 'Nenhum item cadastrado neste processo. Clique em "Adicionar Item" para começar.'}
            </p>
          )}

          {isPorLote ? (
            <div className="space-y-4">
              {Array.from(
                {
                  length: Math.max(
                    dados.quantidadeLotes ?? 2,
                    ...dados.disputas.map((d) => d.loteNumero ?? 0),
                  ),
                },
                (_, idx) => idx + 1,
              ).map((loteNum) => {
                const disputasDoLote = dados.disputas.filter((d) => d.loteNumero === loteNum);
                const pendentesLote = disputasDoLote.filter(
                  (d) => d.tentativas[0]?.resultado === "PENDENTE",
                );
                const fracassadasLote = disputasDoLote.filter(
                  (d) => d.tentativas[0]?.resultado === "FRACASSADA",
                );
                const homologadasLote = disputasDoLote.filter(
                  (d) => d.tentativas[0]?.resultado === "HOMOLOGADA",
                );

                return (
                  <div
                    key={loteNum}
                    className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/30 p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                          Lote {loteNum}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {disputasDoLote.length}{" "}
                          {disputasDoLote.length === 1 ? "item" : "itens"}
                          {disputasDoLote.length > 0 &&
                            ` · ${homologadasLote.length} homologado(s) · ${fracassadasLote.length} fracassado(s) · ${pendentesLote.length} pendente(s)`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {editar && aberto && pendentesLote.length > 0 && (
                          <button
                            type="button"
                            className={botao}
                            onClick={() =>
                              abrirModalResultadoDisputas(
                                pendentesLote,
                                `Registrar resultado — Lote ${loteNum}`,
                                `Informe o resultado e os valores para os ${pendentesLote.length} itens pendentes do Lote ${loteNum}.`,
                                loteNum,
                              )
                            }
                          >
                            Registrar resultado do Lote {loteNum}
                          </button>
                        )}
                        {editar &&
                          aberto &&
                          pendentesLote.length === 0 &&
                          fracassadasLote.length > 0 &&
                          gerenciar(`repetirLote:${loteNum}`, `Nova tentativa (Lote ${loteNum})`)}
                      </div>
                    </div>

                    {form === `repetirLote:${loteNum}` && fracassadasLote.length > 0 && (
                      <FormAcao
                        {...access}
                        onSaved={access.salvar}
                        label={`Abrir nova tentativa — Lote ${loteNum}`}
                        montar={() => ({
                          acao: "repetir",
                          disputaIds: fracassadasLote.map((d) => d.id),
                        })}
                      >
                        <p className="text-sm">
                          Será aberta uma nova rodada pendente para os {fracassadasLote.length} itens fracassados do Lote {loteNum}.
                        </p>
                      </FormAcao>
                    )}

                    {disputasDoLote.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Nenhum item atribuído a este lote. Clique em &ldquo;Configurar lotes&rdquo; para selecionar os itens.
                      </p>
                    ) : (
                      <div className="space-y-3">{disputasDoLote.map(renderDisputaCard)}</div>
                    )}
                  </div>
                );
              })}

              {dados.disputas.some((d) => !d.loteNumero) && (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-2">
                    <div>
                      <h3 className="text-sm font-bold text-amber-950">
                        Itens sem lote atribuído
                      </h3>
                      <p className="text-xs text-amber-900">
                        Use &ldquo;Configurar lotes&rdquo; para vincular estes itens a um lote antes de registrar o resultado.
                      </p>
                    </div>
                    {editar && gerenciar("configurarLotes", "Atribuir aos lotes")}
                  </div>
                  <div className="space-y-3">
                    {dados.disputas.filter((d) => !d.loteNumero).map(renderDisputaCard)}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">{dados.disputas.map(renderDisputaCard)}</div>
          )}
        </Painel>
      )}

      {resultadoModal && (
        <ModalRegistrarResultado
          endpoint={endpoint}
          alvo={resultadoModal}
          onClose={() => setResultadoModal(null)}
          onSaved={() => {
            setResultadoModal(null);
            recarregar();
          }}
        />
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
              <button className={botao} onClick={() => abrir("assinar", true)}>
                Registrar contrato assinado
              </button>
            )
          ))
        }
      >
        {form === "assinar" && (
          <FormAssinatura
            {...access}
            itens={assinaveis}
            objetoPadrao={dados.objeto}
            catalogo={catalogo}
          />
        )}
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

        {dados.contratos.map((contrato) => {
          const isPorLote = contrato.modoAlocacao === "POR_LOTE";
          const temSaldoParaOrdem = contrato.coberturas.some((c) => c.saldoContratual > 0);
          const objetoContrato = contrato.objeto?.trim() || dados.objeto;

          return (
            <article
              key={contrato.id}
              id={"instrumento-" + contrato.id}
              className="scroll-mt-20 space-y-4 rounded-lg border border-slate-200 p-3 sm:p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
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
                    {isPorLote && <PorLoteBadge />}
                  </div>
                  <p className="text-sm text-slate-800">{objetoContrato}</p>
                  <p className="text-xs text-slate-700">
                    CNPJ {contrato.cnpj}
                    {" · Processo SEI (Kit Contrato): "}
                    <strong>{contrato.seiKitContrato || "Não informado"}</strong>
                    {contrato.assinatura && " · Assinatura " + dataLocal(contrato.assinatura)}
                    {" · Vigência "}
                    {dataLocal(contrato.inicioVigencia)} a {dataLocal(contrato.fimVigencia)}
                    {" · Valor global "}
                    <strong>{formatCurrencyBRL(Number(contrato.valorGlobal))}</strong>
                  </p>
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
                    gerenciar("editarContrato:" + contrato.id, "Editar contrato", true)}
                  {editar &&
                    !contrato.archivedAt &&
                    contrato.etapa !== "ENCERRADO" &&
                    temSaldoParaOrdem && (
                      <button
                        type="button"
                        className={botao}
                        onClick={() => abrirModalOrdem(contrato.id)}
                      >
                        Registrar ordem
                      </button>
                    )}
                  {editar &&
                    !contrato.archivedAt &&
                    gerenciar("aditivo:" + contrato.id, "Registrar aditivo")}
                  {editar &&
                    gerente &&
                    !contrato.archivedAt &&
                    contrato.etapa !== "EM_EXECUCAO" &&
                    gerenciar("arquivar:" + contrato.id, "Arquivar contrato")}
                </div>
              </div>

              {form === "editarContrato:" + contrato.id && (
                <FormEditarContrato
                  {...access}
                  contrato={contrato}
                  objetoProcesso={dados.objeto}
                  catalogo={catalogo}
                />
              )}

              {form === "aditivo:" + contrato.id && <FormAditivo {...access} contrato={contrato} />}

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

              {/* Fiscais do Contrato (ordenados: Fiscal Administrativo A-Z, depois Fiscal Técnico A-Z) */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Fiscais do Contrato ({contrato.fiscais.length})
                </h4>
                {contrato.fiscais.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum fiscal vinculado a este contrato. Use &ldquo;Editar contrato&rdquo; para adicionar fiscais.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Tipo</th>
                          <th className="px-3 py-2">Nome Completo</th>
                          <th className="px-3 py-2">Matrícula</th>
                          <th className="px-3 py-2">Cargo</th>
                          <th className="px-3 py-2">Unidade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {contrato.fiscais.map((f) => (
                          <tr key={f.id}>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={
                                  "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold " +
                                  (f.tipo === "FISCAL_ADMINISTRATIVO"
                                    ? "border-blue-200 bg-blue-50 text-blue-900"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-900")
                                }
                              >
                                {TIPO_FISCAL_LABELS[f.tipo] ?? f.tipo}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {f.nomeCompleto}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                              {f.matricula}
                            </td>
                            <td className="px-3 py-2 text-slate-700">{f.cargo}</td>
                            <td className="px-3 py-2 text-slate-700">{f.unidadeNome}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Itens contratados (POR_LOTE vs POR_UNIDADE) */}
              {isPorLote ? (
                <div className="space-y-4">
                  {contrato.lotes.map((lote) => (
                    <div
                      key={lote.id}
                      className="space-y-4 rounded-xl border border-violet-200 bg-violet-50/25 p-3 sm:p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-100 pb-2.5">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <PorLoteBadge compacto />
                            <h4 className="text-sm font-bold text-slate-950">{lote.codigo}</h4>
                          </div>
                          {lote.descricao && (
                            <p className="text-xs text-slate-600">{lote.descricao}</p>
                          )}
                        </div>
                        {editar && !contrato.archivedAt && (
                          <button
                            type="button"
                            className={botaoSecundario}
                            onClick={() => abrir("unidadesLote:" + lote.id, true)}
                          >
                            Gerenciar unidades do lote
                          </button>
                        )}
                      </div>

                      {form === "unidadesLote:" + lote.id &&
                        (catalogo ? (
                          <FormUnidadesLote
                            {...access}
                            contratoId={contrato.id}
                            lote={lote}
                            catalogo={catalogo}
                          />
                        ) : (
                          !erroCatalogo && (
                            <p role="status" className="text-sm text-slate-600">
                              Carregando unidades e itens do PDT…
                            </p>
                          )
                        ))}

                      {/* Itens do Lote (Pool de Saldo Compartilhado) */}
                      <div className="space-y-2">
                        <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Itens do Lote — Saldo Compartilhado ({lote.coberturas.length})
                        </h5>
                        <ul className="divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white">
                          {lote.coberturas.map((cobertura) => {
                            const descricao =
                              cobertura.descricaoObjeto ||
                              cobertura.linha?.descricao ||
                              cobertura.item?.objeto ||
                              "Item do lote";
                            const qtd = toNumberOrNull(cobertura.quantidade);
                            const valorUnit = toNumberOrNull(cobertura.valorUnitario);
                            const valorContratoDireto = toNumberOrNull(cobertura.valorContrato);
                            const valorContratoExibido =
                              valorContratoDireto !== null
                                ? valorContratoDireto
                                : valorUnit !== null && qtd !== null
                                  ? round2(qtd * valorUnit)
                                  : null;
                            const isInvest = cobertura.custeio === "INVESTIMENTO";

                            return (
                              <li key={cobertura.id} className="space-y-2 p-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-semibold text-slate-900">{descricao}</p>
                                    <CusteioBadge custeio={cobertura.custeio} />
                                  </div>
                                </div>

                                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3 lg:grid-cols-5">
                                  <div className="rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
                                    <span className="block text-[11px] text-slate-500">Contratado</span>
                                    <strong className="text-slate-900">
                                      {formatQuantityBR(cobertura.quantidade)}
                                    </strong>
                                  </div>
                                  <div className="rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
                                    <span className="block text-[11px] text-slate-500">
                                      Solicitado em ordens
                                    </span>
                                    <strong className="text-slate-900">
                                      {formatQuantityBR(cobertura.quantidadeOrdenada)}
                                    </strong>
                                  </div>
                                  <div className="rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
                                    <span className="block text-[11px] text-slate-500">Saldo do Lote</span>
                                    <strong
                                      className={
                                        cobertura.saldoContratual > 0
                                          ? "text-emerald-800"
                                          : "text-slate-600"
                                      }
                                    >
                                      {formatQuantityBR(cobertura.saldoContratual)}
                                    </strong>
                                  </div>
                                  <div className="rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
                                    <span className="block text-[11px] text-slate-500">
                                      Valor unitário
                                    </span>
                                    <strong
                                      className={
                                        valorUnit !== null
                                          ? "text-slate-900"
                                          : "font-normal text-slate-500"
                                      }
                                    >
                                      {valorUnit !== null ? formatCurrencyBRL(valorUnit) : "A preencher"}
                                    </strong>
                                  </div>
                                  <div className="rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5">
                                    <span className="block text-[11px] text-slate-500">
                                      {isInvest ? "Valor Total" : "Valor Mensal"}
                                    </span>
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
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      {/* Unidades vinculadas ao Lote */}
                      <div className="space-y-2">
                        <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Unidades vinculadas ao {lote.codigo} ({lote.unidades.length})
                        </h5>
                        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                              <tr>
                                <th className="px-3 py-2">Unidade / Origem</th>
                                <th className="px-3 py-2">Serviço</th>
                                <th className="px-3 py-2 whitespace-nowrap">Teto PDT</th>
                                <th className="px-3 py-2 whitespace-nowrap">Alocado em ordens</th>
                                <th className="px-3 py-2 whitespace-nowrap">Saldo PDT</th>
                                <th className="px-3 py-2">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {lote.unidades.map((u) => {
                                const alocado =
                                  u.valorComprometidoMensal > 0
                                    ? u.valorComprometidoMensal
                                    : u.valorComprometidoPontual;
                                const saldoPdt =
                                  u.valorPdt !== null ? round2(u.valorPdt - alocado) : null;
                                const acimaTeto = saldoPdt !== null && saldoPdt < 0;

                                return (
                                  <tr key={u.id} className="align-top">
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {u.sedeEmserh ? (
                                          <SedeEmserhBadge />
                                        ) : u.unidadeId && u.unidadeNome ? (
                                          <Link
                                            href={"/unidades/" + u.unidadeId}
                                            className="font-semibold text-blue-800 hover:underline"
                                          >
                                            {u.unidadeNome}
                                          </Link>
                                        ) : (
                                          <span className="font-semibold text-slate-800">
                                            {u.unidadeNome ?? "Unidade"}
                                          </span>
                                        )}
                                        {u.foraDoPlano && <ForaDoPlanoBadge />}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 text-slate-700">
                                      {u.descricaoObjeto || "—"}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap font-semibold text-slate-800">
                                      {u.valorPdt !== null ? formatCurrencyBRL(u.valorPdt) : "Não aplicável"}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-slate-800">
                                      {u.valorComprometidoMensal > 0 && (
                                        <div>
                                          <strong>{formatCurrencyBRL(u.valorComprometidoMensal)}</strong>
                                          <span className="ml-1 text-[11px] text-slate-500">mensal</span>
                                        </div>
                                      )}
                                      {u.valorComprometidoPontual > 0 && (
                                        <div>
                                          <strong>{formatCurrencyBRL(u.valorComprometidoPontual)}</strong>
                                          <span className="ml-1 text-[11px] text-slate-500">total</span>
                                        </div>
                                      )}
                                      {u.valorComprometidoMensal === 0 &&
                                        u.valorComprometidoPontual === 0 && (
                                          <span className="text-slate-500">Sem ordens</span>
                                        )}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                      {saldoPdt === null ? (
                                        <span className="text-slate-500">—</span>
                                      ) : acimaTeto ? (
                                        <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-800">
                                          Acima do teto PDT ({formatCurrencyBRL(Math.abs(saldoPdt))})
                                        </span>
                                      ) : (
                                        <span className="font-semibold text-emerald-800">
                                          {formatCurrencyBRL(saldoPdt)}
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                      <Selo
                                        value={u.emExecucao ? "EM_EXECUCAO" : "ASSINADO"}
                                        rotulo={
                                          u.emExecucao ? "Contrato em Execução" : "Contrato Assinado"
                                        }
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Itens contratados e saldo contratual
                </h4>
                <ul className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 bg-slate-50">
                  {(() => {
                    const comparativosByLinha = new Map(
                      contrato.comparativos.map((c) => [c.linhaId, c]),
                    );
                    return contrato.coberturas.map((cobertura) => {
                    const unidadeId = cobertura.unidade?.id ?? cobertura.linha?.unidade.id ?? null;
                    const unidadeNome = cobertura.unidade?.nome ?? cobertura.linha?.unidade.nome ?? null;
                    const descricao =
                      cobertura.descricaoObjeto ||
                      cobertura.linha?.descricao ||
                      cobertura.item?.objeto ||
                      "Item contratual";
                    const valorPdt = toNumberOrNull(cobertura.valorPdt) ?? cobertura.linha?.valorAtual ?? null;
                    const qtd = toNumberOrNull(cobertura.quantidade);
                    const valorUnit = toNumberOrNull(cobertura.valorUnitario);
                    const valorContratoDireto = toNumberOrNull(cobertura.valorContrato);
                    const valorContratoExibido =
                      valorContratoDireto !== null
                        ? valorContratoDireto
                        : valorUnit !== null && qtd !== null
                          ? round2(qtd * valorUnit)
                          : null;
                    const comparativo = cobertura.linhaId
                      ? comparativosByLinha.get(cobertura.linhaId) ?? null
                      : null;
                    const isInvest = cobertura.custeio === "INVESTIMENTO";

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
                        </div>

                        <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3 lg:grid-cols-6">
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">Contratado</span>
                            <strong className="text-slate-900">{formatQuantityBR(cobertura.quantidade)}</strong>
                          </div>
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">Solicitado em ordens</span>
                            <strong className="text-slate-900">
                              {formatQuantityBR(cobertura.quantidadeOrdenada)}
                            </strong>
                          </div>
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">Saldo contratual</span>
                            <strong
                              className={
                                cobertura.saldoContratual > 0 ? "text-emerald-800" : "text-slate-600"
                              }
                            >
                              {formatQuantityBR(cobertura.saldoContratual)}
                            </strong>
                          </div>
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">Valor PDT</span>
                            <strong className="text-slate-900">
                              {valorPdt !== null ? formatCurrencyBRL(valorPdt) : "Não aplicável"}
                            </strong>
                          </div>
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">Valor unitário</span>
                            <strong
                              className={
                                valorUnit !== null ? "text-slate-900" : "font-normal text-slate-500"
                              }
                            >
                              {valorUnit !== null ? formatCurrencyBRL(valorUnit) : "A preencher"}
                            </strong>
                          </div>
                          <div className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                            <span className="block text-[11px] text-slate-500">
                              {isInvest ? "Valor total" : "Valor mensal"}
                            </span>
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
                      </li>
                    );
                  });
                  })()}
                </ul>
              </div>
              )}

              {/* Ordens emitidas */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Ordens emitidas ({contrato.ordens.length})
                </h4>
                {contrato.ordens.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    {dados.legado && !isPorLote
                      ? "Nenhuma ordem registrada (contrato existente em execução pela vigência)."
                      : "Nenhuma ordem emitida até o momento."}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {contrato.ordens.map((ordem) => (
                      <li
                        key={ordem.id}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {labels[ordem.tipo] ?? ordem.tipo} {ordem.numero}
                            </span>
                            {ordem.loteCodigo && (
                              <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-900">
                                {ordem.loteCodigo}
                              </span>
                            )}
                            {ordem.unidadeDestinoNome && (
                              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-900">
                                Destino: {ordem.unidadeDestinoNome}
                              </span>
                            )}
                          </div>
                          <span className="text-slate-600">Início: {dataLocal(ordem.inicio)}</span>
                        </div>
                        {ordem.fiscais && ordem.fiscais.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
                            <span className="font-semibold text-slate-600">
                              Fiscal responsável:
                            </span>
                            {ordem.fiscais.map((f) => (
                              <span
                                key={f.id}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-800"
                              >
                                <strong>{f.nomeCompleto}</strong>
                                <span className="text-slate-500">
                                  (Mat. {f.matricula} · {f.unidadeNome})
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                        {ordem.justificativaTetoPdt && (
                          <div className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
                            <strong>Justificativa (teto PDT):</strong> {ordem.justificativaTetoPdt}
                          </div>
                        )}
                        {ordem.itens.length > 0 && (
                          <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-1.5 text-xs">
                            {ordem.itens.map((oi) => {
                              const isInvest = oi.custeio === "INVESTIMENTO";
                              return (
                                <li
                                  key={oi.id}
                                  className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {oi.sedeEmserh ? (
                                        <SedeEmserhBadge />
                                      ) : (
                                        oi.unidadeNome && (
                                          <strong className="text-slate-800">{oi.unidadeNome}</strong>
                                        )
                                      )}
                                      {oi.foraDoPlano && <ForaDoPlanoBadge />}
                                      <CusteioBadge custeio={oi.custeio} />
                                    </div>
                                    <p className="text-slate-700">{oi.descricaoObjeto}</p>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                                    <span>
                                      Qtd: <strong>{formatQuantityBR(oi.quantidade)}</strong>
                                    </span>
                                    <span>
                                      Unitário:{" "}
                                      <strong>
                                        {oi.valorUnitario !== null
                                          ? formatCurrencyBRL(oi.valorUnitario)
                                          : "—"}
                                      </strong>
                                    </span>
                                    <span>
                                      {isInvest ? "Valor total: " : "Valor mensal: "}
                                      <strong className="text-slate-900">
                                        {oi.valorTotal !== null ? formatCurrencyBRL(oi.valorTotal) : "—"}
                                      </strong>
                                    </span>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Aditivos contratuais */}
              {contrato.aditivos.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Aditivos contratuais ({contrato.aditivos.length})
                  </h4>
                  <ul className="space-y-2">
                    {contrato.aditivos.map((aditivo) => {
                      const globalAnt = toNumberOrNull(aditivo.valorGlobalAnterior);
                      const globalNovo = toNumberOrNull(aditivo.novoValorGlobal);
                      return (
                        <li
                          key={aditivo.id}
                          className="rounded-lg border border-blue-100 bg-blue-50/40 p-3 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="text-sm text-slate-900">{aditivo.numero}</strong>
                              {aditivo.aditivoPrazo && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-900">
                                  Prazo
                                </span>
                              )}
                              {aditivo.aditivoQuantidade && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                                  Quantidade
                                </span>
                              )}
                              {aditivo.aditivoValor && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-950">
                                  Valor
                                </span>
                              )}
                            </div>
                            <span className="text-slate-600">{dataLocal(aditivo.createdAt)}</span>
                          </div>

                          <div className="space-y-1 text-slate-700">
                            {aditivo.aditivoPrazo && (
                              <p>
                                Fim da vigência:{" "}
                                <strong>{dataLocal(aditivo.fimVigenciaAnterior)}</strong> →{" "}
                                <strong className="text-slate-950">
                                  {dataLocal(aditivo.novoFimVigencia)}
                                </strong>
                              </p>
                            )}
                            {globalAnt !== null && globalNovo !== null && (
                              <p>
                                Valor global: <strong>{formatCurrencyBRL(globalAnt)}</strong> →{" "}
                                <strong className="text-slate-950">
                                  {formatCurrencyBRL(globalNovo)}
                                </strong>
                              </p>
                            )}
                            {aditivo.motivoValor && (
                              <p>
                                Motivo alegado pela empresa: <strong>{aditivo.motivoValor}</strong>
                              </p>
                            )}
                            {aditivo.observacao && <p>Observação: {aditivo.observacao}</p>}
                          </div>

                          {aditivo.itens.length > 0 && (
                            <ul className="divide-y divide-blue-100 rounded-md border border-blue-100 bg-white px-2.5 py-1">
                              {aditivo.itens.map((ia) => {
                                const qAnt = toNumberOrNull(ia.quantidadeAnterior);
                                const qNova = toNumberOrNull(ia.novaQuantidade);
                                const uAnt = toNumberOrNull(ia.valorUnitarioAnterior);
                                const uNovo = toNumberOrNull(ia.novoValorUnitario);
                                const cAnt = toNumberOrNull(ia.valorContratoAnterior);
                                const cNovo = toNumberOrNull(ia.novoValorContrato);
                                const isInvest = ia.custeio === "INVESTIMENTO";

                                return (
                                  <li key={ia.id} className="space-y-0.5 py-1.5 text-slate-700">
                                    <p className="font-medium text-slate-900">
                                      {ia.unidadeNome ? `${ia.unidadeNome} · ` : ""}
                                      {ia.descricaoObjeto}
                                    </p>
                                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                                      {qAnt !== null && qNova !== null && qAnt !== qNova && (
                                        <span>
                                          Qtd: {formatQuantityBR(qAnt)} →{" "}
                                          <strong>{formatQuantityBR(qNova)}</strong>
                                        </span>
                                      )}
                                      {uNovo !== null && uAnt !== uNovo && (
                                        <span>
                                          Unitário:{" "}
                                          {uAnt !== null ? formatCurrencyBRL(uAnt) : "—"} →{" "}
                                          <strong>{formatCurrencyBRL(uNovo)}</strong>
                                        </span>
                                      )}
                                      {cNovo !== null && cAnt !== cNovo && (
                                        <span>
                                          {isInvest ? "Valor total: " : "Valor mensal: "}
                                          {cAnt !== null ? formatCurrencyBRL(cAnt) : "—"} →{" "}
                                          <strong>{formatCurrencyBRL(cNovo)}</strong>
                                        </span>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </Painel>

      {ordemModalContratoId &&
        (() => {
          const contratoOrdem = dados.contratos.find((c) => c.id === ordemModalContratoId);
          if (!contratoOrdem) return null;
          return (
            <ModalRegistrarOrdem
              endpoint={endpoint}
              contrato={contratoOrdem}
              catalogo={catalogo}
              onClose={() => setOrdemModalContratoId(null)}
              onSaved={() => {
                setOrdemModalContratoId(null);
                recarregar();
              }}
            />
          );
        })()}

      {dados.auditoria.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 ${
              historicoExpandido ? "border-b border-slate-100" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <History className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Histórico de alterações
                </h2>
                <p className="text-xs text-slate-500">
                  Registro cronológico de edições, resultados, contratos, ordens e aditivos (Horário de Brasília).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                {dados.auditoria.length}{" "}
                {dados.auditoria.length === 1 ? "registro" : "registros"}
              </span>
              <button
                type="button"
                onClick={() => setHistoricoExpandido((prev) => !prev)}
                aria-expanded={historicoExpandido}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {historicoExpandido ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Ocultar</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Expandir</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {historicoExpandido && (
            <ul className="divide-y divide-slate-100 px-4 py-2 sm:px-5">
              {dados.auditoria.map((entry) => (
                <li key={entry.id} className="space-y-1 py-2.5 text-sm text-slate-700">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <strong className="text-slate-950">
                      {eventos[entry.action] ?? entry.action}
                    </strong>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium text-slate-800">{entry.userName}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-xs tabular-nums text-slate-600">
                      {formatDateTimeBR(entry.createdAt)} (Horário de Brasília)
                    </span>
                  </div>
                  {entry.detalhes && entry.detalhes.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                      {entry.detalhes.map((detalhe, idx) => (
                        <li key={idx}>{detalhe}</li>
                      ))}
                    </ul>
                  )}
                  {entry.motivo && (
                    <p className="text-xs text-slate-600">
                      <strong>Motivo:</strong> {entry.motivo}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
