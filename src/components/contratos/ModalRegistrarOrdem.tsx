"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import type { DetalheProcesso } from "@/lib/contratos/consultas";
import { FormOrdem } from "./DetalheForms";
import type { CatalogoContratacao } from "./FormFields";

type Contrato = DetalheProcesso["contratos"][number];

interface ModalRegistrarOrdemProps {
  endpoint: string;
  contrato: Contrato;
  catalogo?: CatalogoContratacao;
  onSaved: () => void;
  onClose: () => void;
}

export function ModalRegistrarOrdem({
  endpoint,
  contrato,
  catalogo,
  onSaved,
  onClose,
}: ModalRegistrarOrdemProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ordem-titulo"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="modal-ordem-titulo" className="text-lg font-bold text-slate-950">
              Registrar ordem — Contrato {contrato.numero}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {contrato.fornecedor} · Selecione o(s) fiscal(is) responsável(is) e os itens abrangidos pela ordem.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Fechar pop-up"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <FormOrdem
            endpoint={endpoint}
            contrato={contrato}
            catalogo={catalogo}
            salvar={onSaved}
            cancelar={onClose}
          />
        </div>
      </div>
    </div>
  );
}
