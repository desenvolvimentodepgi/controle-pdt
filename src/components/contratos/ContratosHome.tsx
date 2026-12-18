"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useSessionUser } from "@/components/AppShell";
import { formatCurrencyBRL } from "@/lib/format";
import { canManageUnit } from "@/lib/permissions";
import { labels, modalidades } from "@/lib/contratos/constants";
import type { ListaContratos } from "@/lib/contratos/consultas";
import { fetchCatalogoContratacao, getCachedCatalogoContratacao } from "./catalogoCache";

const ContratoExistente = dynamic(
  () => import("./Cadastros").then((m) => m.ContratoExistente),
  { ssr: false }
);
const Importacao = dynamic(
  () => import("./Importacao").then((m) => m.Importacao),
  { ssr: false }
);
import {
  botao,
  botaoSecundario,
  CaixaErro,
  CusteioBadge,
  dataLocal,
  ForaDoPlanoBadge,
  formatQuantityBR,
  jsonApi,
  Painel,
  PorLoteBadge,
  SedeEmserhBadge,
  Selo,
  type CatalogoContratacao,
} from "./FormFields";

const etapasContrato = ["EM_EXECUCAO", "ASSINADO", "ENCERRADO", "ARQUIVADO"];
const filtro = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

export function ContratosHome({ initialData }: { initialData?: ListaContratos } = {}) {
  const router = useRouter();
  const gerente = canManageUnit(useSessionUser());
  const [data, setData] = useState<ListaContratos | undefined>(initialData);
  const [catalogo, setCatalogo] = useState<CatalogoContratacao | undefined>(() =>
    getCachedCatalogoContratacao(),
  );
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
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set());
  const lastLoadedKeyRef = useRef<string | null>(
    initialData
      ? JSON.stringify({
          q: "",
          modalidade: "",
          etapa: "",
          origem: "",
          arquivados: false,
          page: 1,
          refresh: 0,
        })
      : null,
  );

  useEffect(() => {
    const currentKey = JSON.stringify({
      q,
      modalidade,
      etapa,
      origem,
      arquivados,
      page,
      refresh,
    });
    if (lastLoadedKeyRef.current === currentKey) {
      return;
    }
    const abort = new AbortController();
    const task = window.setTimeout(() => {
      lastLoadedKeyRef.current = currentKey;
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
  }, [q, modalidade, etapa, origem, arquivados, page, refresh]);

  function abrir(value: NonNullable<typeof painel>) {
    setPainel(painel === value ? null : value);
    if (value === "legado" && !catalogo) {
      setErroCatalogo("");
      fetchCatalogoContratacao()
        .then(setCatalogo)
        .catch((error) => setErroCatalogo(error.message));
    }
  }

  function toggleExpand(contratoId: string) {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(contratoId)) {
        next.delete(contratoId);
      } else {
        next.add(contratoId);
      }
      return next;
    });
  }

  function expandirTudo() {
    if (!data?.rows.length) return;
    setExpandidos(new Set(data.rows.map((r) => r.id)));
  }

  function recolherTudo() {
    setExpandidos(new Set());
  }

  const irParaContrato = (processoId: string, contratoId?: string) =>
    router.push("/contratos/" + processoId + (contratoId ? "#instrumento-" + contratoId : ""));

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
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

      <Painel
        titulo="Contratos cadastrados"
        actions={
          !!data?.rows.length && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={expandirTudo}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Expandir tudo
              </button>
              <button
                type="button"
                onClick={recolherTudo}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Recolher tudo
              </button>
            </div>
          )
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <input
            type="search"
            aria-label="Buscar contratos"
            placeholder="Contrato, aditivo, objeto, fornecedor, CNPJ, SEI ou unidade"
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
                  const isOpen = expandidos.has(row.id);
                  const seiExibido = row.seiKitContrato || row.sei || "—";

                  return (
                    <li key={row.id} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleExpand(row.id)}
                            aria-expanded={isOpen}
                            aria-label={isOpen ? "Recolher itens do contrato" : "Expandir itens do contrato"}
                            className="mt-0.5 rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={hrefContrato}
                                prefetch={false}
                                className="text-sm font-semibold text-blue-800 hover:underline"
                              >
                                Contrato {row.numero}
                                {row.numeroAditivo ? ` · ${row.numeroAditivo}` : ""}
                              </Link>
                              {row.modoAlocacao === "POR_LOTE" && <PorLoteBadge compacto />}
                            </div>
                            <p className="text-xs font-medium text-slate-800">
                              {row.fornecedor} · CNPJ {row.cnpj}
                            </p>
                          </div>
                        </div>
                        <Selo value={row.etapa} />
                      </div>

                      <p className="text-xs text-slate-800">{row.objeto}</p>
                      <p className="text-xs text-slate-600">
                        SEI Kit Contrato: <strong>{seiExibido}</strong>
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {row.legado ? (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                            Contrato existente
                          </span>
                        ) : (
                          <Link
                            href={"/licitacoes/" + row.processoId}
                            prefetch={false}
                            className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800 hover:bg-indigo-100"
                          >
                            Licitação →
                          </Link>
                        )}
                        <span className="text-slate-600">{labels[row.modalidade] ?? row.modalidade}</span>
                        <button
                          type="button"
                          onClick={() => toggleExpand(row.id)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {row.totalItens} {row.totalItens === 1 ? "item" : "itens"}
                        </button>
                      </div>

                      <p className="text-xs text-slate-700">
                        Vigência {dataLocal(row.inicioVigencia)} a {dataLocal(row.fimVigencia)} ·{" "}
                        <strong>{formatCurrencyBRL(row.valorGlobal)}</strong>
                      </p>

                      {isOpen && (
                        <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Itens do contrato
                          </p>
                          {row.itens.length === 0 ? (
                            <p className="text-xs text-slate-500">Nenhum item vinculado.</p>
                          ) : (
                            <ul className="divide-y divide-slate-200/70">
                              {row.itens.map((item) => {
                                const isInvest = item.custeio === "INVESTIMENTO";
                                return (
                                  <li key={item.id} className="space-y-1 py-2 first:pt-0 last:pb-0 text-xs">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {item.loteCodigo && (
                                        <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                                          [{item.loteCodigo}]
                                        </span>
                                      )}
                                      {item.sedeEmserh ? (
                                        <SedeEmserhBadge />
                                      ) : (
                                        item.unidadeNome && (
                                          <strong className="text-slate-800">{item.unidadeNome}</strong>
                                        )
                                      )}
                                      {item.foraDoPlano && <ForaDoPlanoBadge />}
                                      <CusteioBadge custeio={item.custeio} />
                                    </div>
                                    <p className="text-slate-800">{item.descricaoObjeto}</p>
                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-700">
                                      <span>
                                        Qtd: <strong>{formatQuantityBR(item.quantidade)}</strong>
                                        {item.quantidadeOrdenada > 0 && (
                                          <span className="ml-1 text-slate-500">
                                            (Saldo: {formatQuantityBR(item.saldoContratual)})
                                          </span>
                                        )}
                                      </span>
                                      <span>
                                        Unitário:{" "}
                                        <strong>
                                          {item.valorUnitario !== null
                                            ? formatCurrencyBRL(item.valorUnitario)
                                            : "—"}
                                        </strong>
                                      </span>
                                      <span>
                                        {isInvest ? "Valor total: " : "Mensal: "}
                                        <strong className="text-slate-900">
                                          {item.valorContrato !== null
                                            ? formatCurrencyBRL(item.valorContrato)
                                            : "—"}
                                        </strong>
                                      </span>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {row.modoAlocacao === "POR_LOTE" && row.unidades.length > 0 && (
                            <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                              <strong>Unidades atendidas pelo contrato ({row.unidades.length}):</strong>{" "}
                              {row.unidades.join(", ")}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Desktop expandable table */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-slate-700">
                    <tr>
                      <th className="p-3">Contrato</th>
                      <th className="p-3">Objeto</th>
                      <th className="p-3">Processo SEI Kit Contrato</th>
                      <th className="p-3">Origem</th>
                      <th className="p-3">Vigência / Valor Global</th>
                      <th className="p-3">Etapa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => {
                      const hrefContrato = `/contratos/${row.processoId}#instrumento-${row.id}`;
                      const isOpen = expandidos.has(row.id);
                      const seiExibido = row.seiKitContrato || row.sei || "—";

                      return (
                        <Fragment key={row.id}>
                          <tr
                            className={
                              "border-b border-slate-100 align-top transition-colors " +
                              (isOpen ? "bg-blue-50/30" : "hover:bg-slate-50/70")
                            }
                          >
                            <td className="p-3">
                              <div className="flex items-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(row.id)}
                                  aria-expanded={isOpen}
                                  aria-label={isOpen ? "Recolher itens do contrato" : "Expandir itens do contrato"}
                                  className="mt-0.5 shrink-0 rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                                >
                                  {isOpen ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                </button>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Link
                                      href={hrefContrato}
                                      prefetch={false}
                                      className="font-semibold text-blue-800 hover:underline"
                                    >
                                      Contrato {row.numero}
                                    </Link>
                                    {row.numeroAditivo && (
                                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                        {row.numeroAditivo}
                                      </span>
                                    )}
                                    {row.modoAlocacao === "POR_LOTE" && <PorLoteBadge compacto />}
                                  </div>
                                  <p className="text-xs font-medium text-slate-800">
                                    {row.fornecedor} · CNPJ {row.cnpj}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(row.id)}
                                    className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    {row.totalItens} {row.totalItens === 1 ? "item" : "itens"}
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td className="p-3 max-w-xs text-slate-900">
                              <p className="line-clamp-3 leading-snug">{row.objeto}</p>
                            </td>
                            <td className="p-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                              {seiExibido}
                            </td>
                            <td className="p-3 space-y-1">
                              <div>
                                {row.legado ? (
                                  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                    Contrato existente
                                  </span>
                                ) : (
                                  <Link
                                    href={"/licitacoes/" + row.processoId}
                                    prefetch={false}
                                    className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                                    title={row.objetoProcesso}
                                  >
                                    Licitação →
                                  </Link>
                                )}
                              </div>
                              <p className="text-xs text-slate-600">
                                {labels[row.modalidade] ?? row.modalidade}
                              </p>
                            </td>
                            <td className="p-3 text-xs text-slate-700 whitespace-nowrap">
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

                          {isOpen && (
                            <tr className="border-b border-slate-200 bg-slate-50/90">
                              <td colSpan={6} className="px-4 py-3">
                                {row.itens.length === 0 ? (
                                  <p className="text-xs text-slate-500">
                                    Nenhum item cadastrado neste contrato.
                                  </p>
                                ) : (
                                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                    <table className="w-full text-left text-xs">
                                      <thead className="border-b border-slate-200 bg-slate-100/80 text-slate-700">
                                        <tr>
                                          <th className="px-3 py-2">Objeto</th>
                                          <th className="px-3 py-2">Custeio</th>
                                          <th className="px-3 py-2">Quantidade</th>
                                          <th className="px-3 py-2">Valor Unitário</th>
                                          <th className="px-3 py-2">Valor Mensal / Valor Total</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {row.itens.map((item) => {
                                          const isInvest = item.custeio === "INVESTIMENTO";
                                          return (
                                            <tr key={item.id} className="align-top">
                                              <td className="px-3 py-2 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  {item.loteCodigo && (
                                                    <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                                                      [{item.loteCodigo}]
                                                    </span>
                                                  )}
                                                  {item.sedeEmserh ? (
                                                    <SedeEmserhBadge />
                                                  ) : (
                                                    item.unidadeNome && (
                                                      <span className="font-semibold text-slate-800">
                                                        {item.unidadeNome}
                                                      </span>
                                                    )
                                                  )}
                                                  {item.foraDoPlano && <ForaDoPlanoBadge />}
                                                </div>
                                                <p className="text-slate-900">{item.descricaoObjeto}</p>
                                              </td>
                                              <td className="px-3 py-2">
                                                <CusteioBadge custeio={item.custeio} />
                                              </td>
                                              <td className="px-3 py-2 whitespace-nowrap">
                                                <span className="font-semibold text-slate-900">
                                                  {formatQuantityBR(item.quantidade)}
                                                </span>
                                                {item.quantidadeOrdenada > 0 && (
                                                  <span className="block text-[11px] text-slate-500">
                                                    Saldo: {formatQuantityBR(item.saldoContratual)}
                                                  </span>
                                                )}
                                              </td>
                                              <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-800">
                                                {item.valorUnitario !== null
                                                  ? formatCurrencyBRL(item.valorUnitario)
                                                  : "—"}
                                              </td>
                                              <td className="px-3 py-2 whitespace-nowrap">
                                                {item.valorContrato !== null ? (
                                                  <div>
                                                    <strong className="text-slate-900">
                                                      {formatCurrencyBRL(item.valorContrato)}
                                                    </strong>
                                                    <span className="block text-[11px] text-slate-500">
                                                      {isInvest ? "Valor total" : "Mensal"}
                                                    </span>
                                                  </div>
                                                ) : (
                                                  <span className="text-slate-400">—</span>
                                                )}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                                {row.modoAlocacao === "POR_LOTE" && row.unidades.length > 0 && (
                                  <p className="mt-2.5 text-xs text-slate-600">
                                    <strong>Unidades atendidas pelo contrato ({row.unidades.length}):</strong>{" "}
                                    {row.unidades.join(", ")}
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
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
