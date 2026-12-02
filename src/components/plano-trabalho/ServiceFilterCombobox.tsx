"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Layers, Search, X } from "lucide-react";

interface ServiceFilterComboboxProps {
  services: string[];
  value: string;
  onChange: (value: string) => void;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function ServiceFilterCombobox({
  services,
  value,
  onChange,
}: ServiceFilterComboboxProps) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value]);

  const trimmedQuery = query.trim();
  const normalizedQuery = normalizeText(trimmedQuery);

  const filteredServices = useMemo(() => {
    if (!normalizedQuery) return services;
    return services.filter((service) =>
      normalizeText(service).includes(normalizedQuery)
    );
  }, [services, normalizedQuery]);

  const hasExactOptionMatch = useMemo(() => {
    if (!normalizedQuery) return true;
    return services.some((s) => normalizeText(s) === normalizedQuery);
  }, [services, normalizedQuery]);

  const showCustomTermOption = Boolean(trimmedQuery) && !hasExactOptionMatch;

  function selectValue(next: string) {
    onChange(next);
    setQuery(next);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleClear() {
    onChange("");
    setQuery("");
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setQuery(value);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      const total = filteredServices.length + (showCustomTermOption ? 1 : 0);
      if (total > 0) {
        setActiveIndex((prev) => (prev + 1) % total);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      const total = filteredServices.length + (showCustomTermOption ? 1 : 0);
      if (open && total > 0) {
        setActiveIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (!trimmedQuery) {
        selectValue("");
        return;
      }
      if (open && activeIndex >= 0) {
        if (showCustomTermOption) {
          if (activeIndex === 0) {
            selectValue(trimmedQuery);
            return;
          }
          const picked = filteredServices[activeIndex - 1];
          if (picked) {
            selectValue(picked);
            return;
          }
        } else {
          const picked = filteredServices[activeIndex];
          if (picked) {
            selectValue(picked);
            return;
          }
        }
      }
      if (filteredServices.length === 1) {
        selectValue(filteredServices[0]);
      } else {
        selectValue(trimmedQuery);
      }
    }
  }

  const isSelected = Boolean(value);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Layers
          className={`pointer-events-none absolute left-3 h-4 w-4 ${
            isSelected ? "text-blue-700" : "text-slate-400"
          }`}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label="Filtrar por serviço"
          value={query}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(-1);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setOpen(true);
            setActiveIndex(-1);
            if (!next.trim() && value) {
              onChange("");
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Filtrar por serviço (selecione ou digite)..."
          className={`w-full rounded-lg border py-2 pl-9 pr-14 text-sm transition-colors focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 ${
            isSelected
              ? "border-blue-400 bg-blue-50/50 font-medium text-blue-950 placeholder:text-blue-400"
              : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400"
          }`}
        />

        <div className="absolute right-2 flex items-center gap-0.5">
          {query || value ? (
            <button
              type="button"
              onClick={handleClear}
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              aria-label="Limpar filtro de serviço"
              title="Limpar serviço"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setOpen((prev) => !prev);
              if (!open) inputRef.current?.focus();
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Abrir lista de serviços"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                open ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="max-h-72 overflow-y-auto py-1">
            {showCustomTermOption ? (
              <button
                type="button"
                role="option"
                aria-selected={activeIndex === 0}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectValue(trimmedQuery)}
                className={`flex w-full items-center gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs transition-colors ${
                  activeIndex === 0
                    ? "bg-blue-50 text-blue-900"
                    : "text-blue-700 hover:bg-blue-50/70"
                }`}
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Filtrar unidades com serviço contendo{" "}
                  <strong className="font-semibold">“{trimmedQuery}”</strong>
                </span>
              </button>
            ) : null}

            {filteredServices.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                Nenhum serviço cadastrado corresponde a “{trimmedQuery}”.
              </div>
            ) : (
              filteredServices.map((service, idx) => {
                const optionIndex = showCustomTermOption ? idx + 1 : idx;
                const isActive = optionIndex === activeIndex;
                const isCurrent =
                  Boolean(value) &&
                  normalizeText(service) === normalizeText(value);

                return (
                  <button
                    key={service}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectValue(service)}
                    className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs leading-snug transition-colors ${
                      isCurrent
                        ? "bg-blue-50 font-semibold text-blue-900"
                        : isActive
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="break-words">{service}</span>
                    {isCurrent ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">
            <span>
              {filteredServices.length}{" "}
              {filteredServices.length === 1
                ? "serviço disponível"
                : "serviços disponíveis"}
            </span>
            {value ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleClear}
                className="font-semibold text-blue-700 hover:underline"
              >
                Mostrar todos
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
