"use client";

import { useState, type FormEvent } from "react";
import { formatCurrencyBRL } from "@/lib/format";
import { tiposOrdem } from "@/lib/contratos/domain";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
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
  OUTRO_KEY,
  parseOptionalMoney,
  parseQuantity,
  salvarAcao,
  SEDE_EMSERH_KEY,
  SedeEmserhBadge,
  SeletorItemUnidade,
  toNumberOrNull,
  validarSelecaoItem,
  type CatalogoContratacao,
  type ItemSelecaoState,
} from "./FormFields";

type CommonProps = { endpoint: string; salvar: () => void; cancelar: () => void };
type Disputa = DetalheProcesso["disputas"][number];
type DisputaItem = Disputa["itens"][number];
type Contrato = DetalheProcesso["contratos"][number];
type Cobertura = Contrato["coberturas"][number];

function calcularProximoCodigo(disputas: { codigo: string }[]): number {
  let maxNum = 0;
  for (const d of disputas) {
    const trimmed = d.codigo.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

function selecaoInicialDeItem(item?: DisputaItem): ItemSelecaoState {
  if (!item) return criarSelecaoVazia();
  const custeio: "REGULAR" | "INVESTIMENTO" =
    item.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR";
  if (item.sedeEmserh) {
    return {
      unidadeKey: SEDE_EMSERH_KEY,
      linhaKey: "",
      descricaoCustom: item.objeto,
      custeio,
    };
  }
  if (item.foraDoPlano) {
    return {
      unidadeKey: item.unidadeId ?? "",
      linhaKey: OUTRO_KEY,
      descricaoCustom: item.objeto,
      custeio,
    };
  }
  return {
    unidadeKey: item.unidadeId ?? item.linha?.unidadeId ?? "",
    linhaKey: item.linhaId ?? "",
    descricaoCustom: "",
    custeio,
  };
}

export function FormDisputa({
  endpoint,
  salvar,
  onItemAdded,
  cancelar,
  catalogo,
  disputasExistentes,
  disputa,
}: CommonProps & {
  onItemAdded?: () => void;
  catalogo: CatalogoContratacao;
  disputasExistentes: Disputa[];
  disputa?: Disputa;
}) {
  const editando = !!disputa;
  const primeiroItem = disputa?.itens[0];
  const itensExtrasLegados = disputa && disputa.itens.length > 1 ? disputa.itens.slice(1) : [];

  const [codigoManual, setCodigoManual] = useState(disputa?.codigo ?? "");
  const [ultimoCodigoSalvo, setUltimoCodigoSalvo] = useState(0);
  const [selecao, setSelecao] = useState<ItemSelecaoState>(() => selecaoInicialDeItem(primeiroItem));
  const [quantidadeRaw, setQuantidadeRaw] = useState(() => {
    const q = toNumberOrNull(primeiroItem?.quantidade);
    return q !== null ? String(q) : "1";
  });
  const [valorMapaRaw, setValorMapaRaw] = useState(() => {
    const v = toNumberOrNull(primeiroItem?.valorMapaApuracao);
    return v !== null ? String(v) : "";
  });
  const [valorLicitadoRaw, setValorLicitadoRaw] = useState(() => {
    const v = toNumberOrNull(primeiroItem?.valorLicitado);
    return v !== null ? String(v) : "";
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmacao, setConfirmacao] = useState("");

  const proximoSequencial = Math.max(calcularProximoCodigo(disputasExistentes), ultimoCodigoSalvo + 1);
  const codigoExibido = editando ? codigoManual : String(proximoSequencial);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setConfirmacao("");

    const valid = validarSelecaoItem(selecao, catalogo);
    if (!valid.ok) {
      setErro(valid.erro);
      return;
    }

    let quantidade: number;
    let valorMapaApuracao: number | null;
    let valorLicitado: number | null;
    try {
      quantidade = parseQuantity(quantidadeRaw);
      valorMapaApuracao = parseOptionalMoney(valorMapaRaw);
      valorLicitado = parseOptionalMoney(valorLicitadoRaw);
    } catch (error) {
      setErro((error as Error).message);
      return;
    }

    const itemPayload = {
      sedeEmserh: valid.resolved.sedeEmserh,
      unidadeId: valid.resolved.unidadeId,
      linhaId: valid.resolved.linhaId,
      foraDoPlano: valid.resolved.foraDoPlano,
      objeto: valid.resolved.descricao,
      custeio: valid.resolved.custeio,
      quantidade,
      valorMapaApuracao,
      valorLicitado,
    };

    const extrasPayload = itensExtrasLegados.map((item) => ({
      sedeEmserh: item.sedeEmserh,
      unidadeId: item.unidadeId,
      linhaId: item.linhaId,
      foraDoPlano: item.foraDoPlano,
      objeto: item.objeto,
      custeio: (item.custeio === "INVESTIMENTO" ? "INVESTIMENTO" : "REGULAR") as
        | "REGULAR"
        | "INVESTIMENTO",
      quantidade: toNumberOrNull(item.quantidade) ?? 1,
      valorMapaApuracao: toNumberOrNull(item.valorMapaApuracao),
      valorLicitado: toNumberOrNull(item.valorLicitado),
    }));

    setBusy(true);
    try {
      if (editando && disputa) {
        const codigoTrim = codigoManual.trim() || disputa.codigo;
        await salvarAcao(endpoint, {
          acao: "editarDisputa",
          disputaId: disputa.id,
          codigo: codigoTrim,
          itens: [itemPayload, ...extrasPayload],
        });
        salvar();
      } else {
        const codigoAtual = String(proximoSequencial);
        await salvarAcao(endpoint, {
          acao: "incluirDisputa",
          codigo: codigoAtual,
          itens: [itemPayload],
        });
        setUltimoCodigoSalvo(proximoSequencial);
        setSelecao(criarSelecaoVazia());
        setQuantidadeRaw("1");
        setValorMapaRaw("");
        setValorLicitadoRaw("");
        setConfirmacao(`Item ${codigoAtual} adicionado com sucesso.`);
        onItemAdded?.();
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4"
    >
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Código do item
            <input
              type="text"
              className={inputClass + (!editando ? " bg-slate-100 font-semibold text-slate-700" : "")}
              value={codigoExibido}
              readOnly={!editando}
              onChange={(e) => editando && setCodigoManual(e.target.value)}
              required
            />
            {!editando && (
              <span className="text-xs font-normal text-slate-500">Numeração sequencial automática</span>
            )}
          </label>
        </div>

        <SeletorItemUnidade catalogo={catalogo} value={selecao} onChange={setSelecao} />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Quantidade *
            <input
              type="number"
              className={inputClass}
              min={0.0001}
              step={0.0001}
              required
              value={quantidadeRaw}
              onChange={(e) => setQuantidadeRaw(e.target.value)}
            />
          </label>

          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor do Mapa de Apuração (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorMapaRaw}
              onChange={(e) => setValorMapaRaw(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">Opcional — pode ser informado depois</span>
          </label>

          <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
            Valor Licitado (R$)
            <input
              type="number"
              className={inputClass}
              min={0}
              step={0.01}
              value={valorLicitadoRaw}
              onChange={(e) => setValorLicitadoRaw(e.target.value)}
              placeholder="Preenchimento posterior"
            />
            <span className="text-xs font-normal text-slate-500">Opcional — pode ser informado depois</span>
          </label>
        </div>
      </fieldset>

      {confirmacao && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">
          {confirmacao}
        </p>
      )}
      <CaixaErro erro={erro} />

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botao} disabled={busy}>
          {busy ? "Salvando…" : editando ? "Salvar alterações" : "Adicionar Item"}
        </button>
        <button type="button" className={botaoSecundario} onClick={cancelar} disabled={busy}>
          {editando ? "Cancelar" : "Finalizar"}
        </button>
      </div>
    </form>
  );
}

export function FormValoresItem({
  endpoint,
  salvar,
  cancelar,
  item,
}: CommonProps & { item: DisputaItem }) {
  const mapaInicial = toNumberOrNull(item.valorMapaApuracao);
  const licitadoInicial = toNumberOrNull(item.valorLicitado);

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Salvar valores"
      montar={(form) => ({
        acao: "atualizarValoresItem",
        itemId: item.id,
        valorMapaApuracao: parseOptionalMoney(getString(form, "valorMapaApuracao")),
        valorLicitado: parseOptionalMoney(getString(form, "valorLicitado")),
      })}
    >
      <p className="text-xs font-medium text-slate-700">
        Atualizar valores do item: <strong>{item.objeto}</strong>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          name="valorMapaApuracao"
          label="Valor do Mapa de Apuração (R$)"
          type="number"
          required={false}
          min={0}
          step={0.01}
          defaultValue={mapaInicial ?? ""}
          placeholder="Deixe vazio para limpar"
        />
        <Campo
          name="valorLicitado"
          label="Valor Licitado (R$)"
          type="number"
          required={false}
          min={0}
          step={0.01}
          defaultValue={licitadoInicial ?? ""}
          placeholder="Deixe vazio para limpar"
        />
      </div>
    </FormAcao>
  );
}

export function FormValorCobertura({
  endpoint,
  salvar,
  cancelar,
  contratoId,
  cobertura,
}: CommonProps & { contratoId: string; cobertura: Cobertura }) {
  const valorAtual =
    toNumberOrNull(cobertura.valorContrato) ??
    (toNumberOrNull(cobertura.valorUnitario) !== null && toNumberOrNull(cobertura.quantidade) !== null
      ? Math.round(Number(cobertura.quantidade) * Number(cobertura.valorUnitario) * 100) / 100
      : null);

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Salvar valor do contrato"
      montar={(form) => ({
        acao: "atualizarValorCobertura",
        contratoId,
        coberturaId: cobertura.id,
        valorContrato: parseOptionalMoney(getString(form, "valorContrato")),
      })}
    >
      <p className="text-xs font-medium text-slate-700">
        Valor total contratado para:{" "}
        <strong>{cobertura.descricaoObjeto || cobertura.linha?.descricao || cobertura.item?.objeto}</strong>
      </p>
      <Campo
        name="valorContrato"
        label="Valor do Contrato (R$)"
        type="number"
        required={false}
        min={0}
        step={0.01}
        defaultValue={valorAtual ?? ""}
        placeholder="Deixe vazio para limpar"
      />
    </FormAcao>
  );
}

type ItemAssinavel = DisputaItem & { tentativaId: string; codigo: string };

export function FormAssinatura({
  endpoint,
  salvar,
  cancelar,
  itens,
}: CommonProps & { itens: ItemAssinavel[] }) {
  const [selecionados, selecionar] = useState<string[]>(() => itens.map((i) => i.id));

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Registrar contrato assinado"
      montar={(form) => {
        if (!selecionados.length) throw new Error("Selecione os itens abrangidos pelo contrato.");
        return {
          acao: "assinar",
          ...instrumento(form),
          coberturas: itens
            .filter((item) => selecionados.includes(item.id))
            .map((item) => ({
              itemId: item.id,
              tentativaId: item.tentativaId,
              quantidade: parseQuantity(getString(form, item.id + "_qtd")),
              valorContrato: parseOptionalMoney(getString(form, item.id + "_valor")),
              base: item.custeio === "INVESTIMENTO" ? "PONTUAL" : "MENSAL",
            })),
        };
      }}
    >
      <IdentificacaoInstrumento
        incluirAssinatura={true}
        assinaturaObrigatoria={false}
        incluirAditivo={true}
        incluirValorGlobal={true}
      />

      <div className="grid gap-2">
        <p className="text-sm font-semibold text-slate-900">Itens disponíveis para contratação</p>
        {itens.map((item) => {
          const marcado = selecionados.includes(item.id);
          const qtdPadrao = toNumberOrNull(item.quantidade) ?? 1;
          const valorSugerido = toNumberOrNull(item.valorLicitado);
          const valorPdt = toNumberOrNull(item.valorPdt) ?? item.linha?.valorAtual ?? null;
          const nomeUnidade = item.unidade?.nome ?? item.linha?.unidade.nome ?? null;

          return (
            <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={marcado}
                  className="mt-1"
                  onChange={() =>
                    selecionar((rows) =>
                      marcado ? rows.filter((id) => id !== item.id) : [...rows, item.id],
                    )
                  }
                />
                <span className="space-y-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <strong>Item {item.codigo}</strong>
                    {item.sedeEmserh ? (
                      <SedeEmserhBadge />
                    ) : (
                      nomeUnidade && <span className="font-medium text-slate-700">· {nomeUnidade}</span>
                    )}
                    {item.foraDoPlano && <ForaDoPlanoBadge />}
                    <CusteioBadge custeio={item.custeio} />
                  </span>
                  <span className="block text-slate-800">{item.objeto}</span>
                  <span className="block text-xs text-slate-600">
                    Qtd prevista: {formatQuantityBR(qtdPadrao)}
                    {valorPdt !== null ? ` · Valor PDT: ${formatCurrencyBRL(valorPdt)}` : ""}
                    {valorSugerido !== null ? ` · Valor Licitado: ${formatCurrencyBRL(valorSugerido)}` : ""}
                  </span>
                </span>
              </label>

              {marcado && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Campo
                    name={item.id + "_qtd"}
                    label="Quantidade"
                    type="number"
                    min={0.0001}
                    step={0.0001}
                    defaultValue={qtdPadrao}
                  />
                  <Campo
                    name={item.id + "_valor"}
                    label="Valor do Contrato (R$) — opcional"
                    type="number"
                    required={false}
                    min={0}
                    step={0.01}
                    defaultValue={valorSugerido ?? ""}
                    placeholder="Preenchimento posterior"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </FormAcao>
  );
}

export function FormOrdem({
  endpoint,
  salvar,
  cancelar,
  contrato,
}: CommonProps & { contrato: Contrato }) {
  const disponiveis = contrato.coberturas.filter(({ ordemId }) => !ordemId);

  // Agrupa coberturas da mesma linha PDT juntas (regra do backend) e mantém itens sem linha individuais
  const grupos = [
    ...new Map(
      disponiveis.map((cob) => {
        const key = cob.linhaId ?? "cob:" + cob.id;
        return [key, cob] as const;
      }),
    ).entries(),
  ];

  return (
    <FormAcao
      endpoint={endpoint}
      onSaved={salvar}
      cancelar={cancelar}
      label="Cadastrar ordem"
      montar={(form) => {
        const keys = form.getAll("itensOrdem").map(String);
        if (!keys.length) throw new Error("Selecione os itens abrangidos pela ordem.");
        const coberturaIds = disponiveis
          .filter((c) => keys.includes(c.linhaId ?? "cob:" + c.id))
          .map(({ id }) => id);
        return {
          acao: "ordinacao",
          contratoId: contrato.id,
          tipo: getString(form, "tipo"),
          numero: getString(form, "numero"),
          inicio: getString(form, "inicio"),
          coberturaIds,
        };
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Escolha name="tipo" label="Tipo de ordem" options={tiposOrdem} />
        <Campo name="numero" label="Número da ordem" />
        <DateField name="inicio" label="Data de início" prefill />
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-semibold text-slate-900">Itens cobertos pela ordem</p>
        {grupos.map(([key, cob]) => {
          const unidadeNome = cob.sedeEmserh
            ? "Sede EMSERH"
            : cob.unidade?.nome ?? cob.linha?.unidade.nome ?? "Sem unidade";
          const desc = cob.descricaoObjeto || cob.linha?.descricao || cob.item?.objeto || "Item contratual";
          return (
            <label key={key} className="flex items-center gap-2 text-sm text-slate-800">
              <input name="itensOrdem" type="checkbox" value={key} />
              <span>
                <strong>{unidadeNome}</strong> · {cob.linha?.codigoLinha ? `${cob.linha.codigoLinha} · ` : ""}
                {desc}
              </span>
            </label>
          );
        })}
      </div>
    </FormAcao>
  );
}
