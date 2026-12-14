"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCurrencyBRL } from "@/lib/format";
import {
  agrupamentos,
  modalidadeComDisputa,
  modalidades,
  tiposOrdem,
  type ModoAlocacao,
} from "@/lib/contratos/domain";
import { validarListaFiscaisContrato } from "@/lib/contratos/fiscais";
import {
  SeletorFiscaisContrato,
  type FiscalSelecionadoDraft,
} from "./SeletorFiscaisContrato";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  Campo,
  ConstrutorLotes,
  criarLoteVazio,
  criarSelecaoVazia,
  CusteioBadge,
  DateField,
  Escolha,
  ForaDoPlanoBadge,
  FormAcao,
  formatQuantityBR,
  getString,
  IdentificacaoInstrumento,
  inputClass,
  instrumento,
  ModoAlocacaoToggle,
  parseOptionalMoney,
  parseQuantity,
  round2,
  SedeEmserhBadge,
  SeletorItemUnidade,
  serializarLotesPayload,
  toNumberOrNull,
  validarLotesDraft,
  validarSelecaoItem,
  type CatalogoContratacao,
  type ItemSelecaoState,
  type LoteDraft,
} from "./FormFields";

function DadosProcesso({
  objeto,
  modalidade,
  agrupamento,
}: {
  objeto?: string;
  modalidade?: string;
  agrupamento?: string;
}) {
  const [modal, setModal] = useState(modalidade ?? "LICITATORIO");
  const [agrup, setAgrup] = useState(agrupamento ?? "LOTE_UNICO");
  const mostrarAgrupamento = modalidadeComDisputa(modal);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Escolha
        name="modalidade"
        label="Tipo de contratação"
        options={modalidades}
        defaultValue={modal}
        onChange={setModal}
      />
      {mostrarAgrupamento && (
        <Escolha
          name="agrupamento"
          label="Agrupamento da disputa"
          options={agrupamentos}
          value={agrup}
          onChange={setAgrup}
        />
      )}
      {mostrarAgrupamento && agrup === "POR_LOTE" && (
        <Campo
          name="quantidadeLotes"
          label="Quantidade de lotes"
          type="number"
          min={1}
          step={1}
          defaultValue={2}
        />
      )}
      <Campo name="objeto" label="Objeto do processo" defaultValue={objeto} />
      <Campo name="sei" label="Processo SEI (opcional)" required={false} />
    </div>
  );
}

function dadosProcesso(form: FormData) {
  const modalidade = getString(form, "modalidade");
  const agrupamento = modalidadeComDisputa(modalidade)
    ? getString(form, "agrupamento") || "LOTE_UNICO"
    : "LOTE_UNICO";
  const qtdLotesRaw = getString(form, "quantidadeLotes");
  const quantidadeLotes =
    agrupamento === "POR_LOTE" && qtdLotesRaw ? Number(qtdLotesRaw) : undefined;
  return {
    modalidade,
    agrupamento,
    ...(quantidadeLotes && Number.isInteger(quantidadeLotes) ? { quantidadeLotes } : {}),
    objeto: getString(form, "objeto"),
    sei: getString(form, "sei") || undefined,
  };
}

export function NovoProcesso({
  salvar,
  cancelar,
  origem,
}: {
  salvar: (id: string) => void;
  cancelar: () => void;
  origem?: { id: string; objeto: string; modalidade: string; agrupamento: string };
}) {
  return (
    <FormAcao
      endpoint="/api/contratos"
      montar={(form) => ({
        acao: "criar",
        ...dadosProcesso(form),
        origemTentativaId: origem?.id,
      })}
      onSaved={(id) => salvar(id)}
      cancelar={cancelar}
      label={origem ? "Criar processo sucessor" : "Cadastrar processo"}
    >
      <DadosProcesso
        objeto={origem?.objeto}
        modalidade={origem?.modalidade}
        agrupamento={origem?.agrupamento}
      />
    </FormAcao>
  );
}

type ItemContratoDraft = {
  key: string;
  sedeEmserh: boolean;
  unidadeId: string | null;
  unidadeNome: string;
  linhaId: string | null;
  codigoLinha: string | null;
  foraDoPlano: boolean;
  descricaoObjeto: string;
  custeio: "REGULAR" | "INVESTIMENTO";
  valorPdt: number | null;
  quantidade: number;
  valorUnitario: number | null;
  valorContrato: number | null;
};

export function ContratoExistente({
  catalogo,
  salvar,
  cancelar,
  processoId,
}: {
  catalogo: CatalogoContratacao;
  salvar: (id: string, contratoId?: string) => void;
  cancelar: () => void;
  processoId?: string;
}) {
  const [modoAlocacao, setModoAlocacao] = useState<ModoAlocacao>("POR_UNIDADE");
  const [lotes, setLotes] = useState<LoteDraft[]>(() => [criarLoteVazio(1)]);
  const [itens, setItens] = useState<ItemContratoDraft[]>([]);
  const [fiscais, setFiscais] = useState<FiscalSelecionadoDraft[]>([]);
  const [selecao, setSelecao] = useState<ItemSelecaoState>(criarSelecaoVazia);
  const [quantidadeRaw, setQuantidadeRaw] = useState("1");
  const [valorUnitarioRaw, setValorUnitarioRaw] = useState("");
  const [valorContratoRaw, setValorContratoRaw] = useState("");
  const [erroItem, setErroItem] = useState("");
  const [ordens, setOrdens] = useState<number[]>([]);

  const valorGlobalCalculado = useMemo(() => {
    let soma = 0;
    let temAlgumValor = false;
    if (modoAlocacao === "POR_LOTE") {
      for (const lote of lotes) {
        for (const it of lote.itens) {
          const t = toNumberOrNull(it.valorContrato);
          if (t !== null) {
            temAlgumValor = true;
            soma += it.custeio === "INVESTIMENTO" ? t : t * 12;
          }
        }
      }
    } else {
      for (const item of itens) {
        if (item.valorContrato !== null) {
          temAlgumValor = true;
          soma += item.custeio === "INVESTIMENTO" ? item.valorContrato : item.valorContrato * 12;
        }
      }
    }
    return temAlgumValor ? round2(soma) : null;
  }, [modoAlocacao, lotes, itens]);

  const [valorGlobalRaw, setValorGlobalRaw] = useState("");
  const [valorGlobalEditadoManual, setValorGlobalEditadoManual] = useState(false);

  useEffect(() => {
    if (!valorGlobalEditadoManual) {
      setValorGlobalRaw(valorGlobalCalculado !== null ? String(valorGlobalCalculado) : "");
    }
  }, [valorGlobalCalculado, valorGlobalEditadoManual]);

  const disabledLinhaIds = useMemo(
    () => new Set(itens.map((item) => item.linhaId).filter((id): id is string => !!id)),
    [itens],
  );

  const itensComLinha = useMemo(() => itens.filter((item) => !!item.linhaId), [itens]);

  function onQuantidadeChange(nextQtd: string) {
    setQuantidadeRaw(nextQtd);
    const q = Number(nextQtd.trim().replace(",", "."));
    const u = Number(valorUnitarioRaw.trim().replace(",", "."));
    if (nextQtd.trim() && Number.isFinite(q) && q > 0 && valorUnitarioRaw.trim() && Number.isFinite(u) && u >= 0) {
      setValorContratoRaw(String(round2(q * u)));
    }
  }

  function onValorUnitarioChange(nextUnit: string) {
    setValorUnitarioRaw(nextUnit);
    if (!nextUnit.trim()) {
      setValorContratoRaw("");
      return;
    }
    const q = Number(quantidadeRaw.trim().replace(",", "."));
    const u = Number(nextUnit.trim().replace(",", "."));
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u >= 0) {
      setValorContratoRaw(String(round2(q * u)));
    }
  }

  function onValorContratoChange(nextTotal: string) {
    setValorContratoRaw(nextTotal);
    if (!nextTotal.trim()) {
      setValorUnitarioRaw("");
      return;
    }
    const q = Number(quantidadeRaw.trim().replace(",", "."));
    const t = Number(nextTotal.trim().replace(",", "."));
    if (Number.isFinite(q) && q > 0 && Number.isFinite(t) && t >= 0) {
      setValorUnitarioRaw(String(round2(t / q)));
    }
  }

  function adicionarItem() {
    setErroItem("");
    const valid = validarSelecaoItem(selecao, catalogo);
    if (!valid.ok) {
      setErroItem(valid.erro);
      return;
    }

    if (valid.resolved.linhaId && disabledLinhaIds.has(valid.resolved.linhaId)) {
      setErroItem("Esta linha do PDT já foi adicionada a este contrato.");
      return;
    }

    let quantidade: number;
    let valorUnitario: number | null;
    let valorContrato: number | null;
    try {
      quantidade = parseQuantity(quantidadeRaw);
      valorUnitario = parseOptionalMoney(valorUnitarioRaw);
      valorContrato = parseOptionalMoney(valorContratoRaw);
      if (valorContrato === null && valorUnitario !== null) {
        valorContrato = round2(quantidade * valorUnitario);
      } else if (valorUnitario === null && valorContrato !== null && quantidade > 0) {
        valorUnitario = round2(valorContrato / quantidade);
      }
    } catch (error) {
      setErroItem((error as Error).message);
      return;
    }

    const novo: ItemContratoDraft = {
      key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sedeEmserh: valid.resolved.sedeEmserh,
      unidadeId: valid.resolved.unidadeId,
      unidadeNome: valid.resolved.unidadeNome,
      linhaId: valid.resolved.linhaId,
      codigoLinha: valid.resolved.codigoLinha,
      foraDoPlano: valid.resolved.foraDoPlano,
      descricaoObjeto: valid.resolved.descricao,
      custeio: valid.resolved.custeio,
      valorPdt: valid.resolved.valorPdt,
      quantidade,
      valorUnitario,
      valorContrato,
    };

    setItens((prev) => [...prev, novo]);
    setSelecao(criarSelecaoVazia());
    setQuantidadeRaw("1");
    setValorUnitarioRaw("");
    setValorContratoRaw("");
  }

  function removerItem(key: string) {
    setItens((prev) => prev.filter((item) => item.key !== key));
  }

  const labelValorItem =
    selecao.custeio === "INVESTIMENTO"
      ? "Valor Total do item (R$) — opcional"
      : "Valor Mensal do item (R$) — opcional";

  return (
    <FormAcao
      endpoint={processoId ? "/api/contratos/" + processoId : "/api/contratos"}
      montar={(form) => {
        const modalidade = processoId ? "LICITATORIO" : getString(form, "modalidade");
        const dadosInst = instrumento(form);
        const seiKit = dadosInst.seiKitContrato || undefined;
        const objetoContrato = dadosInst.objeto;
        if (!objetoContrato) {
          throw new Error("Informe o objeto do contrato.");
        }
        const erroFiscais = validarListaFiscaisContrato(fiscais);
        if (erroFiscais) throw new Error(erroFiscais);
        const fiscaisPayload = fiscais.map((f) => ({
          fiscalId: f.fiscalId,
          tipo: f.tipo,
        }));

        if (modoAlocacao === "POR_LOTE") {
          const erroLotes = validarLotesDraft(lotes);
          if (erroLotes) throw new Error(erroLotes);
          return {
            acao: "legado",
            modalidade,
            objeto: objetoContrato,
            sei: seiKit,
            contrato: {
              ...dadosInst,
              modoAlocacao: "POR_LOTE",
              objeto: objetoContrato,
              seiKitContrato: seiKit,
              lotes: serializarLotesPayload(lotes),
              fiscais: fiscaisPayload,
            },
          };
        }

        if (!itens.length) {
          throw new Error("Adicione ao menos um item ao contrato antes de cadastrar.");
        }

        return {
          acao: "legado",
          modalidade,
          objeto: objetoContrato,
          sei: seiKit,
          contrato: {
            ...dadosInst,
            modoAlocacao: "POR_UNIDADE",
            objeto: objetoContrato,
            seiKitContrato: seiKit,
            fiscais: fiscaisPayload,
            linhas: itens.map((item) => ({
              sedeEmserh: item.sedeEmserh,
              unidadeId: item.unidadeId,
              linhaId: item.linhaId,
              foraDoPlano: item.foraDoPlano,
              descricaoObjeto: item.descricaoObjeto,
              custeio: item.custeio,
              quantidade: item.quantidade,
              valorUnitario: item.valorUnitario,
              valorContrato: item.valorContrato,
              base: item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL",
            })),
            ordens: ordens.map((key) => ({
              tipo: getString(form, "tipo_" + key),
              numero: getString(form, "ordem_" + key),
              inicio: getString(form, "inicio_" + key),
              linhaIds: form.getAll("ordemLinhas_" + key),
            })),
          },
        };
      }}
      onSaved={(id, result) => salvar(id, result.contratoId)}
      cancelar={cancelar}
      label="Cadastrar contrato"
    >
      {!processoId && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Escolha
            name="modalidade"
            label="Tipo de contratação"
            options={modalidades}
            defaultValue="LICITATORIO"
          />
        </div>
      )}

      <IdentificacaoInstrumento
        incluirObjeto={true}
        objetoObrigatorio={true}
        incluirSeiKitContrato={true}
        incluirAssinatura={false}
        incluirAditivo={true}
        incluirValorGlobal={true}
        valorGlobalValue={valorGlobalRaw}
        onValorGlobalChange={(val) => {
          setValorGlobalRaw(val);
          setValorGlobalEditadoManual(true);
        }}
        valorGlobalSugerido={valorGlobalCalculado}
        onRecalcularValorGlobal={
          valorGlobalEditadoManual
            ? () => {
                setValorGlobalEditadoManual(false);
                setValorGlobalRaw(
                  valorGlobalCalculado !== null ? String(valorGlobalCalculado) : "",
                );
              }
            : undefined
        }
      />

      <SeletorFiscaisContrato
        fiscaisDisponiveis={catalogo.fiscais}
        value={fiscais}
        onChange={setFiscais}
      />

      <ModoAlocacaoToggle value={modoAlocacao} onChange={setModoAlocacao} />

      {modoAlocacao === "POR_LOTE" ? (
        <ConstrutorLotes catalogo={catalogo} lotes={lotes} onChange={setLotes} />
      ) : (
        <>
          {/* Construtor de Itens do Contrato */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Itens do contrato</h3>
            <p className="text-xs text-slate-600">
              Selecione a unidade (ou Sede EMSERH), escolha o item do PDT ou OUTRO, informe quantidade e valores
              (unitário e/ou mensal/total) e clique em &ldquo;Adicionar Item&rdquo;.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {itens.length} {itens.length === 1 ? "item adicionado" : "itens adicionados"}
          </span>
        </div>

        <SeletorItemUnidade
          catalogo={catalogo}
          value={selecao}
          onChange={setSelecao}
          disabledLinhaIds={disabledLinhaIds}
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Quantidade *
            <input
              type="number"
              className={inputClass}
              min={0.0001}
              step={0.0001}
              value={quantidadeRaw}
              onChange={(e) => onQuantidadeChange(e.target.value)}
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor unitário (R$) — opcional
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorUnitarioRaw}
              onChange={(e) => onValorUnitarioChange(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">
              Calcula automaticamente o valor do item.
            </span>
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            {labelValorItem}
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorContratoRaw}
              onChange={(e) => onValorContratoChange(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">
              Pode ser preenchido ou editado posteriormente.
            </span>
          </label>
        </div>

        <CaixaErro erro={erroItem} />

        <div>
          <button type="button" className={botao} onClick={adicionarItem}>
            Adicionar Item
          </button>
        </div>

        {itens.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="p-2.5">Unidade / Objeto</th>
                  <th className="p-2.5">Custeio</th>
                  <th className="p-2.5">Qtd</th>
                  <th className="p-2.5">Valor PDT</th>
                  <th className="p-2.5">Valor Unitário</th>
                  <th className="p-2.5">Valor Mensal / Total</th>
                  <th className="p-2.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itens.map((item) => (
                  <tr key={item.key} className="align-top">
                    <td className="p-2.5 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.sedeEmserh ? (
                          <SedeEmserhBadge />
                        ) : (
                          <span className="font-semibold text-slate-900">{item.unidadeNome}</span>
                        )}
                        {item.foraDoPlano && <ForaDoPlanoBadge />}
                      </div>
                      <p className="text-slate-700">
                        {item.codigoLinha ? `${item.codigoLinha} · ` : ""}
                        {item.descricaoObjeto}
                      </p>
                    </td>
                    <td className="p-2.5">
                      <CusteioBadge custeio={item.custeio} />
                    </td>
                    <td className="p-2.5 font-medium text-slate-800">{formatQuantityBR(item.quantidade)}</td>
                    <td className="p-2.5 text-slate-700">
                      {item.valorPdt !== null ? (
                        formatCurrencyBRL(item.valorPdt)
                      ) : (
                        <span className="text-slate-500">Não se aplica</span>
                      )}
                    </td>
                    <td className="p-2.5 text-slate-800">
                      {item.valorUnitario !== null ? (
                        formatCurrencyBRL(item.valorUnitario)
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="p-2.5 font-medium text-slate-900">
                      {item.valorContrato !== null ? (
                        <div>
                          <span>{formatCurrencyBRL(item.valorContrato)}</span>
                          <span className="block text-[11px] font-normal text-slate-500">
                            {item.custeio === "INVESTIMENTO" ? "Valor total" : "Mensal"}
                          </span>
                        </div>
                      ) : (
                        <span className="font-normal text-slate-500">A preencher</span>
                      )}
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        className="text-xs font-semibold text-red-700 hover:underline"
                        onClick={() => removerItem(item.key)}
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ordens já emitidas (opcional, apenas se houver linhas PDT) */}
      {ordens.map((key) => (
        <div key={key} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex justify-between">
            <p className="text-sm font-semibold">Ordem vinculada (opcional)</p>
            <button
              type="button"
              className="text-sm font-semibold text-red-800 hover:underline"
              onClick={() => setOrdens((rows) => rows.filter((r) => r !== key))}
            >
              Remover ordem
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Escolha name={"tipo_" + key} label="Tipo de ordem" options={tiposOrdem} />
            <Campo name={"ordem_" + key} label="Número da ordem" />
            <DateField name={"inicio_" + key} label="Data de início" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-700">Itens do PDT vinculados a esta ordem:</p>
            {itensComLinha.map((item) => (
              <label key={item.key} className="flex items-center gap-2 text-sm">
                <input name={"ordemLinhas_" + key} value={item.linhaId!} type="checkbox" />
                <span>
                  {item.unidadeNome} · {item.codigoLinha ? `${item.codigoLinha} · ` : ""}
                  {item.descricaoObjeto}
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}

      {itensComLinha.length > 0 && (
        <div>
          <button
            type="button"
            className={botaoSecundario}
            onClick={() => setOrdens((rows) => [...rows, (rows.at(-1) ?? 0) + 1])}
          >
            Adicionar ordem já emitida (opcional)
          </button>
        </div>
      )}
        </>
      )}
    </FormAcao>
  );
}
