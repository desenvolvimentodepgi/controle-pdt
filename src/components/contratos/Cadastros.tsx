"use client";

import { useMemo, useState } from "react";
import { formatCurrencyBRL } from "@/lib/format";
import {
  agrupamentos,
  modalidadeComDisputa,
  modalidades,
  tiposOrdem,
} from "@/lib/contratos/domain";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  Campo,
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
  parseOptionalMoney,
  parseQuantity,
  SedeEmserhBadge,
  SeletorItemUnidade,
  validarSelecaoItem,
  type CatalogoContratacao,
  type ItemSelecaoState,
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
          defaultValue={agrupamento ?? "LOTE_UNICO"}
        />
      )}
      <Campo name="objeto" label="Objeto do processo" defaultValue={objeto} />
      <Campo name="sei" label="Processo SEI (opcional)" required={false} />
    </div>
  );
}

function dadosProcesso(form: FormData) {
  const modalidade = getString(form, "modalidade");
  return {
    modalidade,
    agrupamento: modalidadeComDisputa(modalidade)
      ? getString(form, "agrupamento") || "LOTE_UNICO"
      : "LOTE_UNICO",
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
  const [itens, setItens] = useState<ItemContratoDraft[]>([]);
  const [selecao, setSelecao] = useState<ItemSelecaoState>(criarSelecaoVazia);
  const [quantidadeRaw, setQuantidadeRaw] = useState("1");
  const [valorContratoRaw, setValorContratoRaw] = useState("");
  const [erroItem, setErroItem] = useState("");
  const [ordens, setOrdens] = useState<number[]>([]);

  const disabledLinhaIds = useMemo(
    () => new Set(itens.map((item) => item.linhaId).filter((id): id is string => !!id)),
    [itens],
  );

  const itensComLinha = useMemo(() => itens.filter((item) => !!item.linhaId), [itens]);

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
    let valorContrato: number | null;
    try {
      quantidade = parseQuantity(quantidadeRaw);
      valorContrato = parseOptionalMoney(valorContratoRaw);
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
      valorContrato,
    };

    setItens((prev) => [...prev, novo]);
    setSelecao(criarSelecaoVazia());
    setQuantidadeRaw("1");
    setValorContratoRaw("");
  }

  function removerItem(key: string) {
    setItens((prev) => prev.filter((item) => item.key !== key));
  }

  return (
    <FormAcao
      endpoint={processoId ? "/api/contratos/" + processoId : "/api/contratos"}
      montar={(form) => {
        if (!itens.length) {
          throw new Error("Adicione ao menos um item ao contrato antes de cadastrar.");
        }
        const modalidade = processoId ? "LICITATORIO" : getString(form, "modalidade");
        const sei = processoId ? undefined : getString(form, "sei") || undefined;

        return {
          acao: "legado",
          modalidade,
          sei,
          contrato: {
            ...instrumento(form),
            linhas: itens.map((item) => ({
              sedeEmserh: item.sedeEmserh,
              unidadeId: item.unidadeId,
              linhaId: item.linhaId,
              foraDoPlano: item.foraDoPlano,
              descricaoObjeto: item.descricaoObjeto,
              custeio: item.custeio,
              quantidade: item.quantidade,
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
          <Campo
            name="sei"
            label="Processo SEI (Kit Contrato)"
            required={false}
            placeholder="Número do Processo SEI (opcional)"
          />
        </div>
      )}

      <IdentificacaoInstrumento
        incluirAssinatura={false}
        incluirAditivo={true}
        incluirValorGlobal={true}
      />

      {/* Construtor de Itens do Contrato */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Itens do contrato</h3>
            <p className="text-xs text-slate-600">
              Selecione a unidade (ou Sede EMSERH), escolha o item do PDT ou OUTRO, informe quantidade e clique em
              &ldquo;Adicionar Item&rdquo;.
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

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Quantidade *
            <input
              type="number"
              className={inputClass}
              min={0.0001}
              step={0.0001}
              value={quantidadeRaw}
              onChange={(e) => setQuantidadeRaw(e.target.value)}
            />
          </label>
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor do Contrato (R$) — total do item (opcional)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorContratoRaw}
              onChange={(e) => setValorContratoRaw(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">
              Pode ser preenchido posteriormente na tela de detalhes do contrato.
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
                  <th className="p-2.5">Valor Contrato</th>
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
                    <td className="p-2.5 font-medium text-slate-900">
                      {item.valorContrato !== null ? (
                        formatCurrencyBRL(item.valorContrato)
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
    </FormAcao>
  );
}
