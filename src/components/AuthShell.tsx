import type { ReactNode } from "react";
import Image from "next/image";
import { EnvBanner } from "@/components/EnvBanner";

export const APP_NAME = "Controle de Planos de Trabalho";
export const APP_SUBTITLE =
  "Gestão Corporativa de Planos de Trabalho, Revisões e Contratos";
export const APP_DIRECTORATE =
  "Diretoria Executiva de Planejamento, Governança e Inovação";

/** Layout em duas colunas: painel institucional (azul EMSERH) + formulário. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="min-h-screen"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <EnvBanner />
      <div className="sm:flex sm:min-h-[calc(100vh-2rem)] sm:items-center sm:justify-center sm:p-6">
        <div
          className="mx-auto flex w-full max-w-4xl flex-col overflow-hidden shadow-[0_12px_40px_rgba(6,59,104,0.18)] sm:rounded-2xl md:min-h-[520px] md:flex-row"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-hairline)",
          }}
        >
          {/* Painel institucional */}
          <aside className="relative flex flex-col justify-between overflow-hidden bg-[#063b68] px-8 py-9 text-white md:w-[46%] md:px-10 md:py-12">
            {/* Formas geométricas planas */}
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#0a5a91]"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-[#0a5a91]/70"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-10 right-8 h-24 w-24 rounded-full border-[10px] border-[#a5cf60]/90"
            />

            <div className="relative space-y-4">
              <div className="h-1 w-12 bg-[#a5cf60]" />
              <h1 className="text-2xl font-bold leading-tight md:text-[28px]">
                {APP_NAME}
              </h1>
              <p className="max-w-xs text-sm leading-relaxed text-sky-100">
                {APP_SUBTITLE}
              </p>
            </div>

            <p className="relative mt-10 max-w-xs border-t border-white/20 pt-4 text-xs leading-relaxed text-sky-200 md:mt-0">
              {APP_DIRECTORATE}
            </p>
          </aside>

          {/* Conteúdo (formulário) */}
          <main className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 md:px-12">
            <div className="mx-auto w-full max-w-sm">
              <Image
                src="/logo-emserh.png"
                alt="EMSERH — Empresa Maranhense de Serviços Hospitalares"
                width={220}
                height={72}
                priority
                className="mb-8 h-auto w-44"
              />
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
