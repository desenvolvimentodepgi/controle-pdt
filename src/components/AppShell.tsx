"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUp,
  BarChart3,
  Building2,
  FileSpreadsheet,
  FileText,
  Gavel,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCheck,
  X,
} from "lucide-react";
import { canManageUnit, canManageUsers } from "@/lib/permissions";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import type { SessionUser } from "@/types/domain";
import { StatusBadge } from "@/components/StatusBadge";
import { EnvBanner, EnvChip, IS_HOMOLOGACAO } from "@/components/EnvBanner";
import { useTheme } from "@/components/ThemeProvider";

const SessionUserContext = createContext<SessionUser | null>(null);

export function useSessionUser(): SessionUser | null {
  return useContext(SessionUserContext);
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  group: "exec" | "contracts" | "gov";
  icon: typeof LayoutDashboard;
  exact?: boolean;
  adminOnly?: boolean;
  unitManagerOnly?: boolean;
  homologacaoOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Painel Inicial",
    shortLabel: "Painel",
    group: "exec",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/dashboard",
    label: "Dashboard Gerencial",
    shortLabel: "Dashboard",
    group: "exec",
    icon: BarChart3,
  },
  {
    href: "/unidades",
    label: "Plano de Trabalho",
    shortLabel: "Planos",
    group: "exec",
    icon: Building2,
  },
  {
    href: "/licitacoes",
    label: "Gestão de Licitações",
    shortLabel: "Licitações",
    group: "contracts",
    icon: Gavel,
    homologacaoOnly: true,
  },
  {
    href: "/contratos",
    label: "Gestão de Contratos",
    shortLabel: "Contratos",
    group: "contracts",
    icon: FileText,
    homologacaoOnly: true,
  },
  {
    href: "/fiscais",
    label: "Fiscais de Contrato",
    shortLabel: "Fiscais",
    group: "contracts",
    icon: UserCheck,
    homologacaoOnly: true,
  },
  {
    href: "/revisoes",
    label: "Revisões de PDT",
    shortLabel: "Revisões",
    group: "gov",
    icon: FileSpreadsheet,
  },
  {
    href: "/cadastro-unidades",
    label: "Cadastro de Unidades",
    shortLabel: "Cadastro",
    group: "gov",
    icon: SlidersHorizontal,
    unitManagerOnly: true,
  },
  {
    href: "/usuarios",
    label: "Usuários e Backup",
    shortLabel: "Usuários",
    group: "gov",
    icon: ShieldCheck,
    adminOnly: true,
  },
];

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function resolvePageTitle(pathname: string): string {
  if (pathname === "/") return "Painel Inicial";
  if (pathname.startsWith("/dashboard")) return "Dashboard Gerencial";
  if (pathname.startsWith("/unidades/")) return "Detalhes da Unidade";
  if (pathname.startsWith("/unidades")) return "Plano de Trabalho — Unidades";
  if (pathname.startsWith("/cadastro-unidades")) return "Cadastro de Unidades";
  if (pathname.startsWith("/licitacoes/")) return "Detalhes da Licitação";
  if (pathname.startsWith("/licitacoes")) return "Gestão de Licitações";
  if (pathname.startsWith("/contratos/")) return "Detalhes do Contrato";
  if (pathname.startsWith("/contratos")) return "Gestão de Contratos";
  if (pathname.startsWith("/fiscais")) return "Cadastro de Fiscal de Contrato";
  if (pathname.startsWith("/revisoes/nova")) return "Nova Revisão de PDT";
  if (pathname.startsWith("/revisoes/")) return "Detalhes da Revisão";
  if (pathname.startsWith("/revisoes")) return "Revisões de PDT";
  if (pathname.startsWith("/usuarios")) return "Usuários e Backup";
  return "Controle de PDT";
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "US";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function NavLinkIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <Loader2
      className="ml-auto h-3.5 w-3.5 shrink-0 animate-spin"
      style={{ color: "var(--brand)" }}
      aria-label="Navegando"
    />
  );
}

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setVisible(window.scrollY > 240);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
      className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 inline-flex items-center gap-1.5 rounded-full p-3 sm:px-3.5 sm:py-2.5 text-xs font-semibold shadow-lg transition-opacity hover:opacity-95 focus:outline-none"
      style={{
        backgroundColor: "var(--bg-hero)",
        color: "var(--text-hero)",
        border: "1px solid var(--border-strong)",
      }}
    >
      <ArrowUp className="h-4 w-4 shrink-0" />
      <span className="hidden sm:inline">Voltar ao topo</span>
    </button>
  );
}

export interface AppShellProps {
  user: SessionUser;
  children: ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.homologacaoOnly && !contratosHabilitados) return false;
        if (item.adminOnly && !canManageUsers(user)) return false;
        if (item.unitManagerOnly && !canManageUnit(user)) return false;
        return true;
      }),
    [user]
  );

  const execNavItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === "exec"),
    [visibleNavItems]
  );
  const contractsNavItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === "contracts"),
    [visibleNavItems]
  );
  const govNavItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === "gov"),
    [visibleNavItems]
  );
  const pageTitle = resolvePageTitle(pathname);
  const userInitials = getUserInitials(user.name);
  const isDark = theme === "dark";

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Even if network fails, navigate to login
    }
    router.replace("/login");
  }

  function renderNavGroup(title: string, items: NavItem[]) {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div
          className="px-2.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {title}
        </div>
        {items.map((item) => {
          const active = isRouteActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              className={`nav-item w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left ${
                active ? "active" : ""
              }`}
            >
              <Icon
                className="w-4 h-4 shrink-0"
                style={{
                  color: active ? "var(--brand)" : "var(--text-muted)",
                }}
              />
              <span className="truncate">{item.label}</span>
              <NavLinkIndicator />
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <SessionUserContext.Provider value={user}>
      <div
        className="min-h-screen flex flex-col text-[13px]"
        style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
      >
        <EnvBanner />

        <div className="flex flex-1 min-h-0">
          {/* Sidebar Desktop (grouped rail) */}
          <aside
            className={`hidden md:flex md:w-[244px] md:shrink-0 md:flex-col md:sticky md:overflow-y-auto justify-between p-3.5 ${
              IS_HOMOLOGACAO ? "md:top-7 md:h-[calc(100vh-1.75rem)]" : "md:top-0 md:h-screen"
            }`}
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderRight: "1px solid var(--border-hairline)",
            }}
          >
            <div className="space-y-5">
              {/* Brand Mark */}
              <Link
                href="/"
                prefetch={false}
                className="flex items-center gap-2.5 px-2 pt-0.5 focus:outline-none"
              >
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs tracking-tight shrink-0"
                  style={{
                    backgroundColor: "var(--bg-hero)",
                    color: "var(--text-hero)",
                    border: "1px solid var(--border-strong)",
                  }}
                >
                  PDT
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[13px] tracking-tight truncate">
                      Controle de PDT
                    </span>
                    <EnvChip />
                  </div>
                  <div
                    className="mono text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    EMSERH · DEPGI
                  </div>
                </div>
              </Link>

              {/* Grouped Navigation */}
              <nav className="space-y-4" aria-label="Menu principal">
                {renderNavGroup("Visão Executiva", execNavItems)}
                {renderNavGroup("Contratações", contractsNavItems)}
                {renderNavGroup("Governança", govNavItems)}
              </nav>
            </div>

            {/* Bottom-pinned User Card */}
            <div className="surface-card rounded-xl p-3 space-y-2.5 mt-5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
                  style={{
                    color: IS_HOMOLOGACAO ? "var(--amber)" : "var(--emerald)",
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: IS_HOMOLOGACAO
                        ? "var(--amber)"
                        : "var(--emerald)",
                    }}
                  />
                  {IS_HOMOLOGACAO ? "Homologação" : "Sessão Ativa"}
                </span>

                <StatusBadge kind="role" value={user.role} size="sm" />
              </div>

              <div className="flex items-center gap-2.5">
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand-text)",
                    border: "1px solid var(--brand-border)",
                  }}
                >
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-semibold truncate"
                    title={user.name}
                  >
                    {user.name}
                  </div>
                  <div
                    className="mono text-[10px] truncate"
                    style={{ color: "var(--text-muted)" }}
                    title={user.email}
                  >
                    {user.email}
                  </div>
                </div>
              </div>

              <div
                className="grid grid-cols-2 gap-2 pt-2.5"
                style={{ borderTop: "1px solid var(--border-hairline)" }}
              >
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--bg-inset)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--border-strong)",
                  }}
                  title="Alternar tema Claro / Escuro"
                >
                  {isDark ? (
                    <Sun className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{isDark ? "Claro" : "Escuro"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--rose-soft)",
                    color: "var(--rose)",
                    border: "1px solid var(--rose-border)",
                  }}
                  title="Encerrar sessão"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>{loggingOut ? "Saindo..." : "Sair"}</span>
                </button>
              </div>
            </div>
          </aside>

          {/* Main Column */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Mobile-only Topbar */}
            <header
              className={`sticky ${IS_HOMOLOGACAO ? "top-7" : "top-0"} z-30 h-12 px-4 flex md:hidden items-center justify-between gap-3`}
              style={{
                backgroundColor: "var(--bg-card)",
                borderBottom: "1px solid var(--border-hairline)",
              }}
            >
              <div className="flex items-center gap-2 text-xs min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="inline-flex items-center justify-center rounded-lg p-1.5"
                  style={{
                    color: "var(--text-secondary)",
                    backgroundColor: "var(--bg-inset)",
                    border: "1px solid var(--border-hairline)",
                  }}
                  aria-label="Abrir menu de navegação"
                >
                  <Menu className="h-4.5 w-4.5" />
                </button>

                <span className="font-semibold text-[13px] truncate">
                  {pageTitle}
                </span>
              </div>
            </header>

            {/* Mobile Drawer */}
            {mobileMenuOpen ? (
              <div
                className="fixed inset-0 z-50 flex md:hidden"
                role="dialog"
                aria-modal="true"
                aria-label="Menu móvel"
              >
                <div
                  className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
                  onClick={() => setMobileMenuOpen(false)}
                />
                <div
                  className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-xl"
                  style={{
                    backgroundColor: "var(--bg-sidebar)",
                    borderRight: "1px solid var(--border-hairline)",
                  }}
                >
                  <div
                    className="flex items-center justify-between px-4 py-3.5"
                    style={{
                      backgroundColor: "var(--bg-hero)",
                      color: "var(--text-hero)",
                      borderBottom: "1px solid var(--border-strong)",
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs"
                        style={{
                          backgroundColor: "rgba(56,189,248,0.16)",
                          color: "#7dd3fc",
                        }}
                      >
                        PDT
                      </div>
                      <span className="text-sm font-bold">
                        Controle de PDT
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-md p-1.5 opacity-80 hover:opacity-100"
                      aria-label="Fechar menu"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div
                    className="px-4 py-3 space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-inset)",
                      borderBottom: "1px solid var(--border-hairline)",
                    }}
                  >
                    <div className="text-sm font-semibold truncate">
                      {user.name}
                    </div>
                    <div
                      className="text-xs truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {user.email}
                    </div>
                    <StatusBadge kind="role" value={user.role} size="sm" />
                  </div>

                  <nav
                    className="flex-1 space-y-1 p-3 overflow-y-auto"
                    aria-label="Navegação mobile"
                  >
                    {visibleNavItems.map((item) => {
                      const active = isRouteActive(pathname, item);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          prefetch={false}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`nav-item flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                            active ? "active" : ""
                          }`}
                        >
                          <Icon
                            className="h-4 w-4 shrink-0"
                            style={{
                              color: active
                                ? "var(--brand)"
                                : "var(--text-muted)",
                            }}
                          />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </nav>

                  <div
                    className="p-3 space-y-2"
                    style={{ borderTop: "1px solid var(--border-hairline)" }}
                  >
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-primary)",
                        border: "1px solid var(--border-strong)",
                      }}
                    >
                      {isDark ? (
                        <Sun className="h-3.5 w-3.5" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isDark ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium disabled:opacity-60"
                      style={{
                        backgroundColor: "var(--bg-inset)",
                        color: "var(--text-secondary)",
                        border: "1px solid var(--border-hairline)",
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{loggingOut ? "Saindo..." : "Sair da conta"}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Área de conteúdo principal (Wide 1600px) */}
            <main className="min-w-0 flex-1 overflow-x-clip px-4 py-5 pb-24 sm:px-6 md:pb-8">
              <div className="mx-auto max-w-[1600px] w-full">{children}</div>
            </main>
          </div>
        </div>

        {/* Botão flutuante Voltar ao topo */}
        <ScrollToTopButton />

        {/* Barra de navegação inferior no Mobile */}
        <nav
          className="fixed bottom-0 inset-x-0 z-30 flex md:hidden shadow-sm"
          style={{
            backgroundColor: "var(--bg-card)",
            borderTop: "1px solid var(--border-hairline)",
          }}
          aria-label="Navegação rápida mobile"
        >
          {visibleNavItems.map((item) => {
            const active = isRouteActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 px-0.5 text-[10px] sm:text-[11px] font-medium transition-colors"
                style={{
                  color: active ? "var(--brand-text)" : "var(--text-muted)",
                }}
              >
                <Icon
                  className="h-4 w-4 sm:h-5 sm:w-5 shrink-0"
                  style={{
                    color: active ? "var(--brand)" : "var(--text-muted)",
                  }}
                />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </SessionUserContext.Provider>
  );
}

export default AppShell;
