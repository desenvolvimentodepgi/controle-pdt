"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSessionUser } from "@/components/AppShell";
import { formatCurrencyBRL } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { labels, modalidades } from "@/lib/contratos/domain";
import type { ListaContratos } from "@/lib/contratos/consultas";
import { ContratoExistente } from "./Cadastros";
import { Importacao } from "./Importacao";
import {
  botao,
  botaoSecundario,
  CaixaErro,
  dataLocal,
  jsonApi,
  Painel,
  Selo,
  type CatalogoContratacao,
} from "./FormFields";

const etapasContrato = ["EM_EXECUCAO", "ASSINADO", "ENCERRADO", "ARQUIVADO"];
const filtro = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export function ContratosHome() {
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [data, setData] = useState<ListaContratos>();
  const [catalogo, setCatalogo] = useState<CatalogoContratacao>();
  const [q, setQ] = useState("");
  const [modalidade, setModalidade] = useState("");
  const [etapa, setEtapa] = useState("");
  const [origem, setOrigem] = useState("");
  const [arquivados, setArquivados] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [painel, setPainel] = useState<"legado" | "importar" | null>(null);
  const [erro, setErro] = useState("");
  const [erroCatalogo, setErroCatalogo] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    const task = window.setTimeout(() => {
      const query = new URLSearchParams({
        escopo: "contratos",
        q,
        modalidade,
        etapa,
        origem,
        page: String(page),
        arquivados: arquivados ? "1" : "0",
      });
      setErro("");
      jsonApi<ListaContratos>("/api/contratos?" + query, { signal: abort.signal })
        .then(setData)
        .catch((error) => {
          if (!abort.signal.aborted) setErro(error.message);
        });
    }, 180);
    return () => {
      window.clearTimeout(task);
      abort.abort();
    };
  }, [q, modalidade, etapa, origem, arquivados, page, refresh]);

  function abrir(value: NonNullable<typeof painel>) {
    setPainel(painel === value ? null : value);
    if (value === "legado" && !catalogo) {
      setErroCatalogo("");
      jsonApi<CatalogoContratacao>("/api/contratos/linhas")
        .then(setCatalogo)
        .catch((error) => setErroCatalogo(error.message));
    }
  }

  const irParaContrato = (processoId: string, contratoId?: string) =>
    router.push("/contratos/" + processoId + (contratoId ? "#instrumento-" + contratoId : ""));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">Gestão de Contratos</h1>
          <p className="mt-1 text-sm text-slate-600">
            Contratos existentes e contratos gerados a partir dos processos em Gestão de Licitações.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={botao} onClick={() => abrir("legado")}>
            Cadastrar contrato existente
          </button>
          <Link className={botaoSecundario} href="/api/contratos/importacao" prefetch={false} download>
            Baixar planilha-modelo
          </Link>
          {gerente && (
            <button className={botaoSecundario} onClick={() => abrir("importar")}>
              Importar planilha
            </button>
          )}
        </div>
      </header>

      {painel === "legado" && (
        <Painel titulo="Cadastrar contrato existente">
          <CaixaErro erro={erroCatalogo} />
          {catalogo ? (
            <ContratoExistente
              catalogo={catalogo}
              salvar={irParaContrato}
              cancelar={() => setPainel(null)}
            />
          ) : (
            !erroCatalogo && (
              <p role="status" className="text-sm text-slate-600">
                Carregando unidades e itens do PDT…
              </p>
            )
          )}
        </Painel>
      )}

      {painel === "importar" && (
        <Painel titulo="Importar contratos">
          <Importacao
            onSaved={() => {
              setPage(1);
              setRefresh((v) => v + 1);
            }}
          />
        </Painel>
      )}

      <Painel titulo="Contratos cadastrados">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <input
            type="search"
            aria-label="Buscar contratos"
            placeholder="Contrato, aditivo, fornecedor, CNPJ, SEI ou unidade"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className={filtro}
          />
          <select
            aria-label="Tipo de contratação"
            value={modalidade}
            className={filtro}
            onChange={(event) => {
              setModalidade(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos os tipos</option>
            {modalidades.map((value) => (
              <option key={value} value={value}>
                {labels[value] ?? value}
              </option>
            ))}
          </select>
          <select
            aria-label="Etapa"
            value={etapa}
            className={filtro}
            onChange={(event) => {
              setEtapa(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas as etapas</option>
            {etapasContrato.map((value) => (
              <option key={value} value={value}>
                {labels[value] ?? value}
              </option>
            ))}
          </select>
          <select
            aria-label="Origem do contrato"
            value={origem}
            className={filtro}
            onChange={(event) => {
              setOrigem(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas as origens</option>
            <option value="LEGADO">Contrato existente</option>
            <option value="LICITACAO">Gerado de Licitação</option>
          </select>
          <label className="flex items-center gap-2 px-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={arquivados}
              onChange={(e) => {
                setArquivados(e.target.checked);
                setPage(1);
              }}
            />
            Incluir arquivados
          </label>
        </div>

        <CaixaErro erro={erro} />

        {!data && !erro ? (
          <p role="status" className="text-sm text-slate-600">
            Carregando contratos…
          </p>
        ) : (
          data &&
          (!data.rows.length ? (
            <p className="p-3 text-sm text-slate-600">Nenhum contrato encontrado.</p>
          ) : (
            <>
              {/* Mobile cards */}
              <ul className="divide-y divide-slate-200 sm:hidden">
                {data.rows.map((row) => {
                  const hrefContrato = `/contratos/${row.processoId}#instrumento-${row.id}`;
                  return (
                    <li key={row.id} className="space-y-2 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={hrefContrato}
                          className="text-sm font-semibold text-blue-800 hover:underline"
                        >
                          Contrato {row.numero}
                          {row.numeroAditivo ? ` · ${row.numeroAditivo}` : ""}
                        </Link>
                        <Selo value={row.etapa} />
                      </div>
                      <p className="text-xs font-medium text-slate-800">
                        {row.fornecedor} · CNPJ {row.cnpj}
                      </p>
                      <p className="text-xs text-slate-600">
                        {labels[row.modalidade] ?? row.modalidade}
                        {row.sei ? ` · SEI ${row.sei}` : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {row.legado ? (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                            Contrato existente
                          </span>
                        ) : (
                          <Link
                            href={"/licitacoes/" + row.processoId}
                            className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800 hover:bg-indigo-100"
                          >
                            Licitação →
                          </Link>
                        )}
                        <span className="text-slate-600">
                          {row.totalItens} {row.totalItens === 1 ? "item" : "itens"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Vigência {dataLocal(row.inicioVigencia)} a {dataLocal(row.fimVigencia)} ·{" "}
                        <strong>{formatCurrencyBRL(row.valorGlobal)}</strong>
                      </p>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-slate-700">
                    <tr>
                      <th className="p-3">Contrato / Fornecedor</th>
                      <th className="p-3">Tipo / SEI</th>
                      <th className="p-3">Origem</th>
                      <th className="p-3">Vigência / Valor Global</th>
                      <th className="p-3">Etapa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => {
                      const hrefContrato = `/contratos/${row.processoId}#instrumento-${row.id}`;
                      const resumoUnidades =
                        row.unidades.length <= 2
                          ? row.unidades.join(", ")
                          : `${row.unidades.slice(0, 2).join(", ")} +${row.unidades.length - 2}`;

                      return (
                        <tr key={row.id} className="border-b border-slate-100 align-top">
                          <td className="p-3 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={hrefContrato}
                                className="font-semibold text-blue-800 hover:underline"
                              >
                                Contrato {row.numero}
                              </Link>
                              {row.numeroAditivo && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  {row.numeroAditivo}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-slate-800">
                              {row.fornecedor} · CNPJ {row.cnpj}
                            </p>
                            <p className="text-xs text-slate-500">
                              {row.totalItens} {row.totalItens === 1 ? "item" : "itens"}
                              {resumoUnidades ? ` · ${resumoUnidades}` : ""}
                            </p>
                          </td>
                          <td className="p-3">
                            <p className="text-slate-900">{labels[row.modalidade] ?? row.modalidade}</p>
                            {row.sei && <p className="mt-0.5 text-xs text-slate-600">SEI {row.sei}</p>}
                          </td>
                          <td className="p-3">
                            {row.legado ? (
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                Contrato existente
                              </span>
                            ) : (
                              <Link
                                href={"/licitacoes/" + row.processoId}
                                className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                                title={row.objetoProcesso}
                              >
                                Licitação →
                              </Link>
                            )}
                          </td>
                          <td className="p-3 text-xs text-slate-700">
                            <p>
                              {dataLocal(row.inicioVigencia)} a {dataLocal(row.fimVigencia)}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {formatCurrencyBRL(row.valorGlobal)}
                            </p>
                          </td>
                          <td className="p-3">
                            <Selo value={row.etapa} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ))
        )}

        {!!data && data.total > data.pageSize && (
          <div className="flex items-center justify-between text-sm text-slate-700">
            <span>
              {data.total} contratos · Página {page}
            </span>
            <div className="flex gap-2">
              <button
                className={botaoSecundario}
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <button
                className={botaoSecundario}
                disabled={page * data.pageSize >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </Painel>
    </div>
  );
}
