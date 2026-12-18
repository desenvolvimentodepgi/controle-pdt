"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  labels,
  modalidadeComDisputa,
  modalidades,
  rotuloEtapaProcesso,
} from "@/lib/contratos/constants";
import type { ListaProcessos } from "@/lib/contratos/consultas";
import { botao, botaoSecundario, CaixaErro, jsonApi, Painel, Selo } from "./FormFields";

const NovoProcesso = dynamic(
  () => import("./Cadastros").then((m) => m.NovoProcesso),
  { ssr: false }
);

const etapasLicitacao = [
  "NAO_INICIADO",
  "ABERTA_LICITACAO",
  "ABERTA_ATA",
  "ABERTA_EMERGENCIAL",
  "ABERTA_INDENIZATORIO",
  "AUTORIZADA",
  "HOMOLOGADA",
  "FRACASSADA",
  "PARCIAL",
  "ASSINADO",
  "EM_EXECUCAO",
  "ENCERRADO",
];
const filtro = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export function LicitacoesHome({ initialData }: { initialData?: ListaProcessos } = {}) {
  const router = useRouter();
  const [data, setData] = useState<ListaProcessos | undefined>(initialData);
  const [q, setQ] = useState("");
  const [modalidade, setModalidade] = useState("");
  const [etapa, setEtapa] = useState("");
  const [arquivados, setArquivados] = useState(false);
  const [page, setPage] = useState(1);
  const [abertoNovo, setAbertoNovo] = useState(false);
  const [erro, setErro] = useState("");
  const lastLoadedKeyRef = useRef<string | null>(
    initialData
      ? JSON.stringify({ q: "", modalidade: "", etapa: "", arquivados: false, page: 1 })
      : null,
  );

  useEffect(() => {
    const currentKey = JSON.stringify({ q, modalidade, etapa, arquivados, page });
    if (lastLoadedKeyRef.current === currentKey) {
      return;
    }
    const abort = new AbortController();
    const task = window.setTimeout(() => {
      lastLoadedKeyRef.current = currentKey;
      const query = new URLSearchParams({
        escopo: "licitacoes",
        q,
        modalidade,
        etapa,
        page: String(page),
        arquivados: arquivados ? "1" : "0",
      });
      setErro("");
      jsonApi<ListaProcessos>("/api/contratos?" + query, {
        signal: abort.signal,
      })
        .then(setData)
        .catch((error) => {
          if (!abort.signal.aborted) {
            lastLoadedKeyRef.current = null;
            setErro(error.message);
          }
        });
    }, 180);
    return () => {
      window.clearTimeout(task);
      abort.abort();
    };
  }, [q, modalidade, etapa, arquivados, page]);

  const ir = (id: string) => router.push("/licitacoes/" + id);

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">Gestão de Licitações</h1>
          <p className="mt-1 text-sm text-slate-600">
            Abertura de processos, itens, resultados de disputa, autorizações e geração de contratos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={botao} onClick={() => setAbertoNovo((v) => !v)}>
            Novo processo
          </button>
        </div>
      </header>

      {abertoNovo && (
        <Painel titulo="Novo processo">
          <NovoProcesso salvar={ir} cancelar={() => setAbertoNovo(false)} />
        </Painel>
      )}

      <Painel titulo="Processos em tramitação e concluídos">
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr] xl:grid-cols-[2fr_1fr_1fr_auto]">
          <input
            type="search"
            aria-label="Buscar processos"
            placeholder="SEI, objeto, fornecedor ou unidade"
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
            {etapasLicitacao.map((value) => (
              <option key={value} value={value}>
                {rotuloEtapaProcesso(value)}
              </option>
            ))}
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
            Carregando processos…
          </p>
        ) : (
          data &&
          (!data.rows.length ? (
            <p className="p-3 text-sm text-slate-600">Nenhum processo encontrado.</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-200 sm:hidden">
                {data.rows.map((item) => {
                  const comDisputa = modalidadeComDisputa(item.modalidade);
                  return (
                    <li key={item.id} className="space-y-2 py-3">
                      <Link
                        href={"/licitacoes/" + item.id}
                        prefetch={false}
                        className="block break-words text-sm font-semibold text-blue-800 hover:underline"
                      >
                        {item.objeto}
                      </Link>
                      <p className="text-xs text-slate-600">
                        {labels[item.modalidade] ?? item.modalidade}
                        {comDisputa && " · " + (labels[item.agrupamento] ?? item.agrupamento)}
                        {item.sei && " · SEI " + item.sei}
                      </p>
                      <Selo value={item.etapa} rotulo={rotuloEtapaProcesso(item.etapa)} />
                      {comDisputa && (
                        <p className="text-xs text-slate-700">
                          {item.resultados.homologados} homologados · {item.resultados.fracassados}{" "}
                          fracassados · {item.resultados.pendentes} pendentes
                        </p>
                      )}
                      <p className="text-xs text-slate-700">
                        {item.assinados} assinados · {item.emExecucao} em execução
                      </p>
                    </li>
                  );
                })}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-slate-700">
                    <tr>
                      <th className="p-3">Objeto / SEI</th>
                      <th className="p-3">Tipo</th>
                      <th className="p-3">Etapa</th>
                      <th className="p-3">Resultados / Contratos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((item) => {
                      const comDisputa = modalidadeComDisputa(item.modalidade);
                      return (
                        <tr key={item.id} className="border-b border-slate-100 align-top">
                          <td className="p-3">
                            <Link
                              href={"/licitacoes/" + item.id}
                              prefetch={false}
                              className="font-semibold text-blue-800 hover:underline"
                            >
                              {item.objeto}
                            </Link>
                            {item.sei && <p className="mt-0.5 text-xs text-slate-600">SEI {item.sei}</p>}
                          </td>
                          <td className="p-3">
                            {labels[item.modalidade] ?? item.modalidade}
                            {comDisputa && (
                              <p className="text-xs text-slate-600">
                                {labels[item.agrupamento] ?? item.agrupamento}
                              </p>
                            )}
                          </td>
                          <td className="p-3">
                            <Selo value={item.etapa} rotulo={rotuloEtapaProcesso(item.etapa)} />
                          </td>
                          <td className="p-3 text-xs text-slate-700">
                            {comDisputa && (
                              <p>
                                {item.resultados.homologados} homologados · {item.resultados.fracassados}{" "}
                                fracassados · {item.resultados.pendentes} pendentes
                              </p>
                            )}
                            <p>
                              {item.assinados} assinados · {item.emExecucao} em execução
                            </p>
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
              {data.total} processos · Página {page}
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
