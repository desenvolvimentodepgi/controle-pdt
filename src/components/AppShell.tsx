"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUp,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  FileSpreadsheet,
  Gavel,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { canManageUnit, canManageUsers } from "@/lib/permissions";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import type { SessionUser } from "@/types/domain";
import { StatusBadge } from "@/components/StatusBadge";

const SessionUserContext = createContext<SessionUser | null>(null);

export function useSessionUser(): SessionUser | null {
  return useContext(SessionUserContext);
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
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
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/dashboard",
    label: "Dashboard Gerencial",
    shortLabel: "Dashboard",
    icon: BarChart3,
  },
  {
    href: "/unidades",
    label: "Plano de Trabalho",
    shortLabel: "Planos",
    icon: Building2,
  },
  {
    href: "/cadastro-unidades",
    label: "Cadastro de Unidades",
    shortLabel: "Cadastro",
    icon: SlidersHorizontal,
    unitManagerOnly: true,
  },
  {
    href: "/licitacoes",
    label: "Gestão de Licitações",
    shortLabel: "Licitações",
    icon: Gavel,
    homologacaoOnly: true,
  },
  {
    href: "/contratos",
    label: "Gestão de Contratos",
    shortLabel: "Contratos",
    icon: FileText,
    homologacaoOnly: true,
  },
  {
    href: "/revisoes",
    label: "Revisões",
    shortLabel: "Revisões",
    icon: FileSpreadsheet,
  },
  {
    href: "/usuarios",
    label: "Usuários e Backup",
    shortLabel: "Usuários",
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

export interface AppShellProps {
  user: SessionUser;
  children: ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setShowScrollTop(window.scrollY > 240);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.homologacaoOnly && !contratosHabilitados) return false;
    if (item.adminOnly && !canManageUsers(user)) return false;
    if (item.unitManagerOnly && !canManageUnit(user)) return false;
    return true;
  });

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Even if network fails, navigate to login
    } finally {
      router.push("/login");
      router.refresh();
      setLoggingOut(false);
    }
  }

  return (
    <SessionUserContext.Provider value={user}>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Topbar fixa institucional */}
        <header className="sticky top-0 z-40 h-16 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
          <div className="flex h-full items-center justify-between gap-3 px-4 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex md:hidden items-center justify-center rounded-lg p-2 text-slate-200 hover:bg-slate-800 hover:text-white"
                aria-label="Abrir menu de navegação"
              >
                <Menu className="h-5 w-5" />
              </button>

              <Link
                href="/"
                className="flex items-center gap-2.5 min-w-0 focus:outline-none"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm sm:text-base font-bold tracking-tight text-white">
                    Controle de Planos de Trabalho
                  </div>
                  <div className="hidden sm:block truncate text-[11px] text-slate-300">
                    Diretoria Executiva de Planejamento, Governança e Inovação
                  </div>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-sm font-medium text-white leading-tight max-w-[220px] truncate">
                  {user.name}
                </span>
                <span className="text-[11px] text-slate-300 leading-tight max-w-[220px] truncate">
                  {user.email}
                </span>
              </div>

              <div className="hidden md:block">
                <StatusBadge kind="role" value={user.role} size="md" />
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors disabled:opacity-60"
                title="Encerrar sessão"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? "Saindo..." : "Sair"}</span>
              </button>
            </div>
          </div>
        </header>

        <div className="flex flex-1 min-h-0">
          {/* Sidebar Desktop */}
          <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:overflow-y-auto border-r border-slate-200 bg-white">
            <div className="flex flex-1 flex-col justify-between p-4">
              <nav className="space-y-1.5" aria-label="Menu principal">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Módulos
                </p>
                {visibleNavItems.map((item) => {
                  const active = isRouteActive(pathname, item);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-blue-50 text-blue-700 border border-blue-100 shadow-2xs"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-blue-700" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Sessão ativa
                </div>
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {user.name}
                </div>
                <div>
                  <StatusBadge kind="role" value={user.role} size="sm" />
                </div>
              </div>
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen ? (
            <div
              className="fixed inset-0 z-50 flex md:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Menu móvel"
            >
              <div
                className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-4 text-white">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700">
                      <ClipboardCheck className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-bold">Controle de Planos de Trabalho</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                    aria-label="Fechar menu"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 space-y-1.5">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {user.name}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {user.email}
                  </div>
                  <StatusBadge kind="role" value={user.role} size="sm" />
                </div>

                <nav className="flex-1 space-y-1 p-3" aria-label="Navegação mobile">
                  {visibleNavItems.map((item) => {
                    const active = isRouteActive(pathname, item);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-blue-50 text-blue-700 border border-blue-100"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? "text-blue-700" : "text-slate-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>

                <div className="border-t border-slate-200 p-3">
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{loggingOut ? "Saindo..." : "Sair da conta"}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Área de conteúdo principal */}
          <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-5 pb-24 sm:px-6 lg:px-8 md:pb-8">
            <div className="mx-auto max-w-[1600px]">{children}</div>
          </main>
        </div>

        {/* Botão flutuante Voltar ao topo */}
        {showScrollTop ? (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Voltar ao topo"
            title="Voltar ao topo"
            className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900 p-3 sm:px-3.5 sm:py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-blue-700 hover:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            <ArrowUp className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Voltar ao topo</span>
          </button>
        ) : null}

        {/* Barra de navegação inferior no Mobile */}
        <nav
          className="fixed bottom-0 inset-x-0 z-30 flex md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-xs shadow-sm"
          aria-label="Navegação rápida mobile"
        >
          {visibleNavItems.map((item) => {
            const active = isRouteActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 px-0.5 text-[10px] sm:text-[11px] font-medium transition-colors ${
                  active ? "text-blue-700" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 ${
                    active ? "text-blue-700" : "text-slate-400"
                  }`}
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
