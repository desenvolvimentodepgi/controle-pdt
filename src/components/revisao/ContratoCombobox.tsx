"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import type { ContratoGrupo } from "./types";

interface ContratoComboboxProps {
  id?: string;
  contratos: ContratoGrupo[];
  value: string;
  onChange: (nextContrato: string) => void;
  disabled?: boolean;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatContratoLabel(c: ContratoGrupo): string {
  const unitWord = c.totalUnidades === 1 ? "unidade ativa" : "unidades ativas";
  const lineWord = c.totalLinhasAtivas === 1 ? "linha" : "linhas";
  return `${c.contratoGestao} — ${c.totalUnidades} ${unitWord} (${c.totalLinhasAtivas} ${lineWord} · ${formatCurrencyBRL(c.valorTotalVigente)})`;
}

export function ContratoCombobox({
  id,
  contratos,
  value,
  onChange,
  disabled = false,
}: ContratoComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedGrupo = useMemo(
    () => contratos.find((c) => c.contratoGestao === value) ?? null,
    [contratos, value]
  );

  const selectedDisplayText = useMemo(
    () => (selectedGrupo ? formatContratoLabel(selectedGrupo) : value),
    [selectedGrupo, value]
  );

  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setIsTyping(false);
        setSearchTerm("");
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const normalizedQuery = isTyping ? normalizeText(searchTerm) : "";

  const filteredContratos = useMemo(() => {
    if (!normalizedQuery) return contratos;

    const directMatches: ContratoGrupo[] = [];
    const unitMatches: ContratoGrupo[] = [];

    for (const c of contratos) {
      const matchesContrato = normalizeText(c.contratoGestao).includes(
        normalizedQuery
      );
      if (matchesContrato) {
        directMatches.push(c);
        continue;
      }
      const matchesUnit = c.unidades.some((u) =>
        normalizeText(u.nome).includes(normalizedQuery)
      );
      if (matchesUnit) {
        unitMatches.push(c);
      }
    }

    return [...directMatches, ...unitMatches];
  }, [contratos, normalizedQuery]);

  const inputValue = isTyping ? searchTerm : selectedDisplayText;

  function openList() {
    if (disabled) return;
    setOpen(true);
    setActiveIndex(-1);
  }

  function selectContrato(nextContrato: string) {
    onChange(nextContrato);
    setOpen(false);
    setIsTyping(false);
    setSearchTerm("");
    setActiveIndex(-1);
  }

  function handleClear() {
    if (disabled) return;
    onChange("");
    setSearchTerm("");
    setIsTyping(true);
    setOpen(true);
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    if (event.key === "Escape") {
      setOpen(false);
      setIsTyping(false);
      setSearchTerm("");
      setActiveIndex(-1);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(filteredContratos.length > 0 ? 0 : -1);
        return;
      }
      if (filteredContratos.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredContratos.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(
          filteredContratos.length > 0 ? filteredContratos.length - 1 : -1
        );
        return;
      }
      if (filteredContratos.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? filteredContratos.length - 1 : prev - 1
        );
      }
      return;
    }

    if (event.key === "Enter" && open) {
      if (activeIndex >= 0 && activeIndex < filteredContratos.length) {
        event.preventDefault();
        selectContrato(filteredContratos[activeIndex].contratoGestao);
      } else if (filteredContratos.length === 1) {
        event.preventDefault();
        selectContrato(filteredContratos[0].contratoGestao);
      }
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          value={inputValue}
          onFocus={() => {
            openList();
          }}
          onClick={() => {
            openList();
          }}
          onChange={(e) => {
            setIsTyping(true);
            setSearchTerm(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Digite o nº do contrato (ex.: 178/2019) ou nome da unidade..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-16 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
        />

        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {(value || (isTyping && searchTerm)) && !disabled ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Limpar contrato selecionado"
              title="Limpar"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (open) {
                setOpen(false);
                setIsTyping(false);
                setSearchTerm("");
                setActiveIndex(-1);
              } else {
                openList();
                inputRef.current?.focus();
              }
            }}
            aria-label={open ? "Fechar lista de contratos" : "Abrir lista de contratos"}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Contratos de Gestão"
          className="absolute z-30 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {filteredContratos.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-500">
              Nenhum contrato encontrado para &ldquo;{searchTerm.trim()}&rdquo;.
            </div>
          ) : (
            filteredContratos.map((c, index) => {
              const isSelected = c.contratoGestao === value;
              const isActive = index === activeIndex;
              const unitNamesPreview = c.unidades
                .slice(0, 2)
                .map((u) => u.nome)
                .join(" · ");
              const remainingUnits = c.unidades.length - 2;
              const matchingUnits = normalizedQuery
                ? c.unidades.filter((u) =>
                    normalizeText(u.nome).includes(normalizedQuery)
                  )
                : [];

              return (
                <button
                  key={c.contratoGestao}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectContrato(c.contratoGestao);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-950"
                      : isSelected
                        ? "bg-slate-50 text-slate-900"
                        : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-bold text-slate-900">
                        {c.contratoGestao}
                      </span>
                      <span className="text-xs text-slate-600 tabular-nums">
                        {c.totalUnidades}{" "}
                        {c.totalUnidades === 1
                          ? "unidade ativa"
                          : "unidades ativas"}{" "}
                        · {c.totalLinhasAtivas}{" "}
                        {c.totalLinhasAtivas === 1 ? "linha" : "linhas"} ·{" "}
                        {formatCurrencyBRL(c.valorTotalVigente)}
                      </span>
                    </div>

                    {c.unidades.length > 0 ? (
                      <div className="truncate text-[11px] text-slate-500">
                        {matchingUnits.length > 0
                          ? `Correspondência: ${matchingUnits
                              .slice(0, 2)
                              .map((u) => u.nome)
                              .join(" · ")}${
                              matchingUnits.length > 2
                                ? ` (+${matchingUnits.length - 2})`
                                : ""
                            }`
                          : `${unitNamesPreview}${
                              remainingUnits > 0 ? ` (+${remainingUnits})` : ""
                            }`}
                      </div>
                    ) : null}
                  </div>

                  {isSelected ? (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
