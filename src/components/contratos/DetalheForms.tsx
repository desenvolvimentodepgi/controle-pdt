"use client";

import { useState } from "react";
import { tiposOrdem } from "@/lib/contratos/domain";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import {
  Campo, CustosLinha, custosLinha, DateField, Escolha, EscolherLinhas, FormAcao, getNumber, getString,
  IdentificacaoInstrumento, instrumento, textoLinha, type LinhaCatalogo,
} from "./FormFields";

type CommonProps = { endpoint: string; salvar: () => void; cancelar: () => void };
type Disputa = DetalheProcesso["disputas"][number];
type Contrato = DetalheProcesso["contratos"][number];

export function FormDisputa({ endpoint, salvar, cancelar, linhas, agrupamento, disputa }: CommonProps & {
  linhas: LinhaCatalogo[]; agrupamento: string; disputa?: Disputa;
}) {
  const porItem = agrupamento === "POR_ITEM";
  const inicial = disputa?.itens.map(({ linha }) => linha) ?? [];
  const [selecionadas, selecionar] = useState<LinhaCatalogo[]>([...new Map(inicial.map((linha) => [linha.id, linha])).values()]);
  return (
    <FormAcao endpoint={endpoint} onSaved={salvar} cancelar={cancelar} montar={(form) => {
      if (!selecionadas.length) throw new Error("Selecione as linhas do PDT incluídas na disputa.");
      return {
        acao: disputa ? "editarDisputa" : "incluirDisputa", disputaId: disputa?.id,
        codigo: getString(form, "codigo"), objeto: getString(form, "objeto"),
        itens: selecionadas.flatMap((l) => (porItem ? getString(form, "objeto") : getString(form, "objeto_" + l.id))
          .split("\n").map((objeto) => objeto.trim()).filter(Boolean).map((objeto) => ({ linhaId: l.id, objeto }))),
      };
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo name="codigo" label="Código do item ou lote" defaultValue={disputa?.codigo ?? (agrupamento === "LOTE_UNICO" ? "1" : undefined)} />
        <Campo name="objeto" label="Objeto da disputa" defaultValue={disputa?.objeto} />
      </div>
      <EscolherLinhas data={linhas} selected={selecionadas} onChange={selecionar} />
      {!porItem && selecionadas.map((linha) => {
        const anterior = disputa?.itens.filter((row) => row.linhaId === linha.id).map(({ objeto }) => objeto).join("\n") || linha.descricao;
        return (
            <label key={linha.id} className="grid gap-1 text-sm font-medium text-slate-800">
              {textoLinha(linha)}
              <textarea name={"objeto_" + linha.id} required defaultValue={anterior} rows={2}
                className="rounded-md border border-slate-300 bg-white p-2" aria-label={"Objetos da disputa — " + textoLinha(linha)} />
              <span className="text-xs font-normal text-slate-600">Use uma linha de texto por objeto.</span>
            </label>
          );
      })}
    </FormAcao>
  );
}

type ItemAssinavel = Disputa["itens"][number] & { tentativaId: string; codigo: string };

export function FormAssinatura({ endpoint, salvar, cancelar, itens }: CommonProps & { itens: ItemAssinavel[] }) {
  const [selecionados, selecionar] = useState<string[]>([]);
  return (
    <FormAcao endpoint={endpoint} onSaved={salvar} cancelar={cancelar} label="Registrar assinatura" montar={(form) => {
      if (!selecionados.length) throw new Error("Selecione os itens abrangidos pelo contrato.");
      return {
        acao: "assinar", ...instrumento(form),
        coberturas: itens.filter((item) => selecionados.includes(item.id)).map((item) => ({
          itemId: item.id, tentativaId: item.tentativaId, ...custosLinha(form, item.id, item.linha),
        })),
      };
    }}>
      <IdentificacaoInstrumento />
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Itens disponíveis</p>
        {itens.map((item) => {
          const marcado = selecionados.includes(item.id);
          return (
            <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={marcado} className="mt-1"
                  onChange={() => selecionar((rows) => marcado ? rows.filter((id) => id !== item.id) : [...rows, item.id])} />
                <span><strong>{item.codigo} · {item.objeto}</strong><br />{textoLinha(item.linha)}</span>
              </label>
              {marcado && <CustosLinha prefix={item.id} linha={item.linha} />}
            </div>
          );
        })}
      </div>
    </FormAcao>
  );
}

export function FormOrdem({ endpoint, salvar, cancelar, contrato }: CommonProps & { contrato: Contrato }) {
  const disponiveis = contrato.coberturas.filter(({ ordemId }) => !ordemId);
  const linhas = [...new Map(disponiveis.map(({ linha }) => [linha.id, linha])).values()];
  return (
    <FormAcao endpoint={endpoint} onSaved={salvar} cancelar={cancelar} label="Cadastrar ordem" montar={(form) => {
      const linhaIds = form.getAll("linhas");
      if (!linhaIds.length) throw new Error("Selecione as linhas abrangidas pela ordem.");
      return {
        acao: "ordinacao", contratoId: contrato.id, tipo: getString(form, "tipo"), numero: getString(form, "numero"),
        inicio: getString(form, "inicio"), coberturaIds: disponiveis.filter((c) => linhaIds.includes(c.linhaId)).map(({ id }) => id),
      };
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Escolha name="tipo" label="Tipo de ordem" options={tiposOrdem} />
        <Campo name="numero" label="Número da ordem" />
        <DateField name="inicio" label="Data de início" prefill />
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Linhas cobertas</p>
        {linhas.map((linha) => <label key={linha.id} className="flex items-center gap-2 text-sm">
          <input name="linhas" type="checkbox" value={linha.id} />{textoLinha(linha)}
        </label>)}
      </div>
    </FormAcao>
  );
}

export function FormIndenizatorio({ endpoint, salvar, cancelar, dados }: CommonProps & { dados: DetalheProcesso }) {
  const [selecionadas, selecionar] = useState<LinhaCatalogo[]>([]);
  const linhas = [...new Map(dados.disputas.flatMap((d) => d.itens)
    .filter(({ linha }) => linha.custeio === "REGULAR" && linha.ativa && !linha.archivedAt && linha.unidade.ativa && !linha.unidade.archivedAt)
    .map(({ linha }) => [linha.id, linha])).values()];
  const [linha] = selecionadas;
  return (
    <FormAcao endpoint={endpoint} onSaved={salvar} cancelar={cancelar} montar={(form) => {
      if (!linha) throw new Error("Selecione uma linha de custeio regular.");
      return {
        acao: "indenizatorio", processoId: dados.id, linhaId: linha.id, fornecedor: getString(form, "fornecedor"),
        quantidade: getNumber(form, "indenizatorio_qtd"), valorUnitario: getNumber(form, "indenizatorio_valor"),
        inicio: getString(form, "inicio"), tipoOrdem: getString(form, "tipo"), numeroOrdem: getString(form, "ordem"),
      };
    }} label="Cadastrar indenizatório">
      <EscolherLinhas data={linhas} selected={selecionadas} onChange={selecionar} single />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Campo name="fornecedor" label="Fornecedor" />
        <DateField name="inicio" label="Data de início" prefill />
        <Escolha name="tipo" label="Tipo de ordem" options={tiposOrdem} />
        <Campo name="ordem" label="Número da ordem" />
      </div>
      {linha && <CustosLinha prefix="indenizatorio" linha={linha} />}
    </FormAcao>
  );
}
