"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSessionUser } from "@/components/AppShell";
import { canManageUnit } from "@/lib/permissions";
import { labels, modalidades, rotuloEtapaProcesso } from "@/lib/contratos/domain";
import type { listarProcessos } from "@/lib/contratos/consultas";
import { ContratoExistente, NovoProcesso } from "./Cadastros";
import { Importacao } from "./Importacao";
import { botao, botaoSecundario, CaixaErro, jsonApi, Painel, Selo, type LinhaCatalogo } from "./FormFields";

const etapas = ["NAO_INICIADO", "ABERTA_LICITACAO", "ABERTA_DISPENSA", "AUTORIZADA", "HOMOLOGADA", "FRACASSADA", "PARCIAL", "ASSINADO", "EM_EXECUCAO", "ENCERRADO"];
const filtro = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export function ContratosHome() {
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [data, setData] = useState<Awaited<ReturnType<typeof listarProcessos>>>();
  const [linhas, setLinhas] = useState<LinhaCatalogo[]>();
  const [q, setQ] = useState("");
  const [modalidade, setModalidade] = useState("");
  const [etapa, setEtapa] = useState("");
  const [arquivados, setArquivados] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [painel, setPainel] = useState<"novo" | "legado" | "importar" | null>(null);
  const [erro, setErro] = useState("");
  const [erroLinhas, setErroLinhas] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    const task = window.setTimeout(() => {
      const query = new URLSearchParams({ q, modalidade, etapa, page: String(page), arquivados: arquivados ? "1" : "0" });
      setErro("");
      jsonApi<Awaited<ReturnType<typeof listarProcessos>>>("/api/contratos?" + query, { signal: abort.signal })
        .then(setData).catch((error) => { if (!abort.signal.aborted) setErro(error.message); });
    }, 180);
    return () => { window.clearTimeout(task); abort.abort(); };
  }, [q, modalidade, etapa, arquivados, page, refresh]);

  function abrir(value: NonNullable<typeof painel>) {
    setPainel(painel === value ? null : value);
    if (value === "legado" && !linhas) {
      setErroLinhas("");
      jsonApi<LinhaCatalogo[]>("/api/contratos/linhas").then(setLinhas).catch((error) => setErroLinhas(error.message));
    }
  }
  const ir = (id: string) => router.push("/contratos/" + id);
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">Gestão de Contratos</h1>
        <div className="flex flex-wrap gap-2">
          <button className={botao} onClick={() => abrir("novo")}>Novo processo</button>
          <button className={botaoSecundario} onClick={() => abrir("legado")}>Cadastrar contrato existente</button>
          <Link className={botaoSecundario} href="/api/contratos/importacao" prefetch={false} download>Baixar planilha-modelo</Link>
          {gerente && <button className={botaoSecundario} onClick={() => abrir("importar")}>Importar planilha</button>}
        </div>
      </header>
      {painel === "novo" && <Painel titulo="Novo processo"><NovoProcesso salvar={ir} cancelar={() => setPainel(null)} /></Painel>}
      {painel === "legado" && (
        <Painel titulo="Cadastrar contrato existente">
          <CaixaErro erro={erroLinhas} />
          {linhas ? <ContratoExistente linhas={linhas} salvar={ir} cancelar={() => setPainel(null)} />
            : !erroLinhas && <p role="status" className="text-sm text-slate-600">Carregando linhas do PDT…</p>}
        </Painel>
      )}
      {painel === "importar" && <Painel titulo="Importar contratos"><Importacao onSaved={() => { setPage(1); setRefresh((v) => v + 1); }} /></Painel>}
      <Painel titulo="Processos">
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr] xl:grid-cols-[2fr_1fr_1fr_auto]">
          <input type="search" aria-label="Buscar processos" placeholder="SEI, contrato, fornecedor ou unidade"
            value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className={filtro} />
          <select aria-label="Tipo de contratação" value={modalidade} className={filtro}
            onChange={(event) => { setModalidade(event.target.value); setPage(1); }}>
            <option value="">Todos os tipos</option>
            {[...modalidades, "INDENIZATORIO"].map((value) => <option key={value} value={value}>{labels[value]}</option>)}
          </select>
          <select aria-label="Etapa" value={etapa} className={filtro}
            onChange={(event) => { setEtapa(event.target.value); setPage(1); }}>
            <option value="">Todas as etapas</option>
            {etapas.map((value) => <option key={value} value={value}>{rotuloEtapaProcesso(value)}</option>)}
          </select>
          <label className="flex items-center gap-2 px-2 text-sm">
            <input type="checkbox" checked={arquivados} onChange={(e) => { setArquivados(e.target.checked); setPage(1); }} />
            Incluir arquivados
          </label>
        </div>
        <CaixaErro erro={erro} />
        {!data && !erro ? <p role="status" className="text-sm text-slate-600">Carregando processos…</p> :
          data && (!data.rows.length ? <p className="p-3 text-sm text-slate-600">Nenhum processo encontrado.</p> : (
            <>
            <ul className="divide-y divide-slate-200 sm:hidden">
              {data.rows.map((item) => (
                <li key={item.id} className="space-y-2 py-3">
                  <Link href={"/contratos/" + item.id} className="block break-words text-sm font-semibold text-blue-800 hover:underline">
                    {item.objeto}
                  </Link>
                  <p className="text-xs text-slate-600">
                    {labels[item.modalidade]}{item.modalidade === "LICITATORIO" && " · " + labels[item.agrupamento]}{item.sei && " · SEI " + item.sei}
                  </p>
                  <Selo value={item.etapa} rotulo={rotuloEtapaProcesso(item.etapa)} />
                  {!item.legado && item.modalidade === "LICITATORIO" && (
                    <p className="text-xs text-slate-700">{item.resultados.homologados} homologados · {item.resultados.fracassados} fracassados · {item.resultados.pendentes} pendentes</p>
                  )}
                  <p className="text-xs text-slate-700">{item.assinados} assinados · {item.emExecucao} em execução
                    {!!item.indenizatorios && " · " + item.indenizatorios + " indenizatórios"}</p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50 text-slate-700">
                  <tr><th className="p-3">Objeto / SEI</th><th className="p-3">Tipo</th><th className="p-3">Etapa</th><th className="p-3">Resultados</th></tr>
                </thead>
                <tbody>{data.rows.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 align-top">
                    <td className="p-3">
                      <Link href={"/contratos/" + item.id} className="font-semibold text-blue-800 hover:underline">{item.objeto}</Link>
                      {item.sei && <p className="mt-0.5 text-xs text-slate-600">SEI {item.sei}</p>}
                    </td>
                    <td className="p-3">{labels[item.modalidade]}<p className="text-xs text-slate-600">{item.modalidade === "LICITATORIO" ? labels[item.agrupamento] : ""}</p></td>
                    <td className="p-3"><Selo value={item.etapa} rotulo={rotuloEtapaProcesso(item.etapa)} /></td>
                    <td className="p-3 text-xs text-slate-700">
                      {!item.legado && item.modalidade === "LICITATORIO" && (
                        <p>{item.resultados.homologados} homologados · {item.resultados.fracassados} fracassados · {item.resultados.pendentes} pendentes</p>
                      )}
                      <p>{item.assinados} assinados · {item.emExecucao} em execução{item.indenizatorios ? " · " + item.indenizatorios + " indenizatórios" : ""}</p>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            </>
          ))}
        {!!data && data.total > data.pageSize && (
          <div className="flex items-center justify-between text-sm text-slate-700">
            <span>{data.total} processos · Página {page}</span>
            <div className="flex gap-2">
              <button className={botaoSecundario} disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
              <button className={botaoSecundario} disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>Próxima</button>
            </div>
          </div>
        )}
      </Painel>
    </div>
  );
}
