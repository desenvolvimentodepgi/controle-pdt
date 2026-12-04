"use client";

import { useState } from "react";
import { agrupamentos, modalidades, tiposOrdem } from "@/lib/contratos/domain";
import {
  botaoSecundario, Campo, CustosLinha, custosLinha, DateField, Escolha, EscolherLinhas, FormAcao, getString,
  IdentificacaoInstrumento, instrumento, textoLinha, type LinhaCatalogo,
} from "./FormFields";

function DadosProcesso({ objeto, modalidade, agrupamento }: {
  objeto?: string; modalidade?: string; agrupamento?: string;
}) {
  const [modal, setModal] = useState(modalidade ?? "LICITATORIO");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Escolha name="modalidade" label="Tipo de contratação" options={modalidades} defaultValue={modal} onChange={setModal} />
      {modal === "LICITATORIO" && (
        <Escolha name="agrupamento" label="Agrupamento da disputa" options={agrupamentos} defaultValue={agrupamento} />
      )}
      <Campo name="objeto" label="Objeto do processo" defaultValue={objeto} />
      <Campo name="sei" label="Processo SEI" required={false} />
    </div>
  );
}

function dadosProcesso(form: FormData) {
  return {
    modalidade: getString(form, "modalidade"), agrupamento: getString(form, "agrupamento") || "LOTE_UNICO",
    objeto: getString(form, "objeto"), sei: getString(form, "sei") || undefined,
  };
}

export function NovoProcesso({ salvar, cancelar, origem }: {
  salvar: (id: string) => void; cancelar: () => void;
  origem?: { id: string; objeto: string; modalidade: string; agrupamento: string };
}) {
  return (
    <FormAcao endpoint="/api/contratos" montar={(form) => ({
      acao: "criar", ...dadosProcesso(form), origemTentativaId: origem?.id,
    })} onSaved={salvar} cancelar={cancelar} label={origem ? "Criar processo sucessor" : "Cadastrar processo"}>
      <DadosProcesso objeto={origem?.objeto} modalidade={origem?.modalidade} agrupamento={origem?.agrupamento} />
    </FormAcao>
  );
}

export function ContratoExistente({ linhas, salvar, cancelar, processoId }: {
  linhas: LinhaCatalogo[]; salvar: (id: string) => void; cancelar: () => void; processoId?: string;
}) {
  const [selecionadas, selecionar] = useState<LinhaCatalogo[]>([]);
  const [ordens, setOrdens] = useState<number[]>([]);
  return (
    <FormAcao endpoint={processoId ? "/api/contratos/" + processoId : "/api/contratos"} montar={(form) => {
      if (!selecionadas.length) throw new Error("Selecione ao menos uma linha do PDT.");
      return {
        acao: "legado",
        ...(processoId ? { modalidade: "LICITATORIO", agrupamento: "LOTE_UNICO", objeto: "Cadastro existente" } : dadosProcesso(form)),
        contrato: {
          ...instrumento(form),
          linhas: selecionadas.map((linha) => custosLinha(form, linha.id, linha)),
          ordens: ordens.map((key) => ({
            tipo: getString(form, "tipo_" + key), numero: getString(form, "ordem_" + key),
            inicio: getString(form, "inicio_" + key), linhaIds: form.getAll("ordemLinhas_" + key),
          })),
        },
      };
    }} onSaved={salvar} cancelar={cancelar} label="Cadastrar contrato">
      {!processoId && <DadosProcesso />}
      <IdentificacaoInstrumento />
      <EscolherLinhas data={linhas} selected={selecionadas} onChange={selecionar} />
      {selecionadas.map((linha) => (
        <div key={linha.id} className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-sm font-semibold">{textoLinha(linha)}</p>
          <CustosLinha prefix={linha.id} linha={linha} />
        </div>
      ))}
      {ordens.map((key) => (
        <div key={key} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex justify-between">
            <p className="text-sm font-semibold">Ordem vinculada</p>
            <button type="button" className="text-sm font-semibold text-red-800" onClick={() => setOrdens((rows) => rows.filter((r) => r !== key))}>
              Remover ordem
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Escolha name={"tipo_" + key} label="Tipo de ordem" options={tiposOrdem} />
            <Campo name={"ordem_" + key} label="Número da ordem" />
            <DateField name={"inicio_" + key} label="Data de início" />
          </div>
          {selecionadas.map((linha) => (
            <label key={linha.id} className="flex items-center gap-2 text-sm">
              <input name={"ordemLinhas_" + key} value={linha.id} type="checkbox" />{textoLinha(linha)}
            </label>
          ))}
        </div>
      ))}
      {selecionadas.length > 0 && <button type="button" className={botaoSecundario} onClick={() => setOrdens((rows) => [...rows, (rows.at(-1) ?? 0) + 1])}>
        Adicionar ordem já emitida
      </button>}
    </FormAcao>
  );
}
