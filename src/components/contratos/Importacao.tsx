"use client";

import { useState } from "react";
import { botao, botaoSecundario, CaixaErro } from "./FormFields";

type Resultado = {
  chave: string;
  novos: { aba: string; linha: number; mensagem: string }[];
  existentes: Resultado["novos"];
  erros: Resultado["novos"];
};

export function Importacao({ onSaved }: { onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmado, setConfirmado] = useState(false);

  async function enviar(modo: "previa" | "confirmar") {
    if (!file) return;
    setOcupado(true);
    setErro("");
    setConfirmado(false);
    const data = new FormData();
    data.append("arquivo", file);
    data.append("modo", modo);
    if (modo === "confirmar" && resultado) data.append("chave", resultado.chave);
    try {
      const response = await fetch("/api/contratos/importacao", { method: "POST", body: data });
      const json = await response.json().catch(() => null);
      if (!response.ok && !Array.isArray(json?.erros)) throw new Error(json?.error || "Falha ao importar a planilha.");
      setResultado(json);
      if (modo === "confirmar" && response.ok) {
        setConfirmado(true);
        onSaved();
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-2 text-sm font-medium text-slate-800">
          Planilha preenchida (.xlsx)
          <input type="file" accept=".xlsx" disabled={ocupado} onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setResultado(null);
            setErro("");
            setConfirmado(false);
          }} className="max-w-full rounded-lg border border-slate-300 p-2 text-sm" />
        </label>
        <button type="button" className={botaoSecundario} disabled={!file || ocupado} onClick={() => enviar("previa")}>
          {ocupado ? "Processando…" : "Conferir planilha"}
        </button>
      </div>
      <CaixaErro erro={erro} />
      {confirmado && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Importação confirmada.</p>}
      {resultado && (
        <>
          <p className="text-sm text-slate-800" role="status">
            {resultado.novos.length} novos · {resultado.existentes.length} existentes · {resultado.erros.length} erros
          </p>
          <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-100"><tr><th className="p-2">Aba</th><th>Linha</th><th>Situação</th></tr></thead>
              <tbody>{[
                ...resultado.erros.map((row) => ({ ...row, erro: true })),
                ...resultado.novos, ...resultado.existentes,
              ].map((row, index) => (
                <tr key={index} className={"border-t border-slate-100 " + ("erro" in row ? "text-red-800" : "text-slate-800")}>
                  <td className="p-2">{row.aba}</td><td>{row.linha || "—"}</td><td className="py-2 pr-2">{row.mensagem}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {!resultado.erros.length && !!resultado.novos.length && !confirmado && (
            <button type="button" className={botao} disabled={ocupado} onClick={() => enviar("confirmar")}>
              Confirmar importação
            </button>
          )}
        </>
      )}
    </div>
  );
}
