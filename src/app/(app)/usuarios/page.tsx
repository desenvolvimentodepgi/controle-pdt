"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import {
  ROLE_LABELS,
  formatDateBR,
  formatDateTimeBR,
} from "@/lib/format";
import { canManageUsers } from "@/lib/permissions";
import { ROLES, type Role } from "@/types/domain";
import { useSessionUser } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { StatusBadge } from "@/components/StatusBadge";

interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface BackupRecord {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  reason: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace(".", ",")} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2).replace(".", ",")} MB`;
}

export default function UsuariosBackupPage() {
  const currentUser = useSessionUser();
  const isAllowed = canManageUsers(currentUser);

  const [activeTab, setActiveTab] = useState<"usuarios" | "backup">("usuarios");

  // Estado Usuários
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);

  // Modal Criar/Editar Usuário
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState<Role>("REVISAO_CONTRATOS");
  const [formPassword, setFormPassword] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [userSaving, setUserSaving] = useState(false);
  const [userModalError, setUserModalError] = useState<string | null>(null);

  // ConfirmModal Ativar/Desativar
  const [toggleTarget, setToggleTarget] = useState<UserRecord | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  // Estado Backup
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(true);
  const [backupsError, setBackupsError] = useState<string | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAllowed) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const response = await fetch("/api/users", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as
        | UserRecord[]
        | { users?: UserRecord[]; error?: string };

      if (!response.ok) {
        const msg =
          !Array.isArray(payload) && payload.error
            ? payload.error
            : "Não foi possível carregar os usuários.";
        throw new Error(msg);
      }

      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.users)
        ? payload.users
        : [];
      setUsers(list);
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : "Erro ao listar usuários."
      );
    } finally {
      setUsersLoading(false);
    }
  }, [isAllowed]);

  const loadBackups = useCallback(async () => {
    if (!isAllowed) return;
    setBackupsLoading(true);
    setBackupsError(null);
    try {
      const response = await fetch("/api/backup", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as
        | BackupRecord[]
        | { backups?: BackupRecord[]; error?: string };

      if (!response.ok) {
        const msg =
          !Array.isArray(payload) && payload.error
            ? payload.error
            : "Não foi possível listar os arquivos de backup.";
        throw new Error(msg);
      }

      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.backups)
        ? payload.backups
        : [];
      setBackups(list);
    } catch (err) {
      setBackupsError(
        err instanceof Error ? err.message : "Erro ao carregar backups."
      );
    } finally {
      setBackupsLoading(false);
    }
  }, [isAllowed]);

  useEffect(() => {
    if (isAllowed) {
      void loadUsers();
      void loadBackups();
    }
  }, [isAllowed, loadUsers, loadBackups]);

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-rose-600">
              Erro 403 — Acesso Restrito
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              Área Exclusiva do Analista Administrativo
            </h1>
            <p className="text-sm text-slate-600">
              A gestão de contas de usuários e cópias de segurança do banco de dados é permitida apenas para usuários com perfil{" "}
              <strong>Analista Administrativo</strong>.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              Voltar ao Painel Inicial
            </Link>
          </div>
        </div>
      </div>
    );
  }

  function openCreateUserModal() {
    setEditingUser(null);
    setFormName("");
    setFormEmail("");
    setFormRole("REVISAO_CONTRATOS");
    setFormPassword("");
    setFormActive(true);
    setUserModalError(null);
    setUserModalOpen(true);
  }

  function openEditUserModal(target: UserRecord) {
    setEditingUser(target);
    setFormName(target.name);
    setFormEmail(target.email);
    setFormRole(target.role);
    setFormPassword("");
    setFormActive(target.active);
    setUserModalError(null);
    setUserModalOpen(true);
  }

  async function handleSaveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (userSaving) return;

    setUserModalError(null);
    const trimmedName = formName.trim();
    const trimmedEmail = formEmail.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setUserModalError("Informe o nome com pelo menos 2 caracteres.");
      return;
    }
    if (!trimmedEmail) {
      setUserModalError("Informe um e-mail válido.");
      return;
    }
    if (!editingUser && formPassword.length < 6) {
      setUserModalError("A senha inicial deve ter no mínimo 6 caracteres.");
      return;
    }
    if (editingUser && formPassword.length > 0 && formPassword.length < 6) {
      setUserModalError("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    setUserSaving(true);
    try {
      const endpoint = editingUser
        ? `/api/users/${editingUser.id}`
        : "/api/users";
      const method = editingUser ? "PATCH" : "POST";

      const body: Record<string, unknown> = {
        name: trimmedName,
        email: trimmedEmail,
        role: formRole,
        active: formActive,
      };
      if (formPassword.length > 0) {
        body.password = formPassword;
      }

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setUserModalError(
          payload.error || "Não foi possível salvar os dados do usuário."
        );
        return;
      }

      setUserModalOpen(false);
      await loadUsers();
    } catch {
      setUserModalError("Falha de conexão ao salvar usuário.");
    } finally {
      setUserSaving(false);
    }
  }

  async function handleConfirmToggleActive() {
    if (!toggleTarget || toggleLoading) return;
    setToggleLoading(true);
    setToggleError(null);
    try {
      const response = await fetch(`/api/users/${toggleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !toggleTarget.active }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setToggleError(
          payload.error || "Não foi possível alterar o status do usuário."
        );
        return;
      }

      setToggleTarget(null);
      await loadUsers();
    } catch {
      setToggleError("Erro de conexão ao alterar status do usuário.");
    } finally {
      setToggleLoading(false);
    }
  }

  async function handleCreateBackup() {
    if (creatingBackup) return;
    setCreatingBackup(true);
    setBackupsError(null);
    setBackupSuccess(null);
    try {
      const response = await fetch("/api/backup", {
        method: "POST",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        backup?: BackupRecord;
        filename?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          payload.error || "Não foi possível gerar o backup agora."
        );
      }
      const createdFilename =
        payload.backup?.filename ?? payload.filename ?? "backup gerado";
      setBackupSuccess(`Backup criado com sucesso: ${createdFilename}`);
      await loadBackups();
    } catch (err) {
      setBackupsError(
        err instanceof Error ? err.message : "Falha ao gerar backup."
      );
    } finally {
      setCreatingBackup(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Usuários e Backup
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gerencie perfis de acesso internos, exportações CSV e cópias de segurança do banco SQLite.
          </p>
        </div>

        {activeTab === "usuarios" ? (
          <button
            type="button"
            onClick={openCreateUserModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors self-start sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            <span>Novo Usuário</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/backup/export-csv"
              download
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Exportar Plano Vigente (CSV)</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCreateBackup()}
              disabled={creatingBackup}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors disabled:opacity-60"
            >
              <DatabaseBackup className="h-4 w-4" />
              <span>
                {creatingBackup ? "Gerando backup..." : "Gerar Backup Agora"}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Abas */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6" aria-label="Seções de administração">
          <button
            type="button"
            onClick={() => setActiveTab("usuarios")}
            className={`inline-flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors ${
              activeTab === "usuarios"
                ? "border-blue-700 text-blue-700"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Usuários ({users.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("backup")}
            className={`inline-flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors ${
              activeTab === "backup"
                ? "border-blue-700 text-blue-700"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
            }`}
          >
            <DatabaseBackup className="h-4 w-4" />
            <span>Backup e Exportação ({backups.length})</span>
          </button>
        </nav>
      </div>

      {/* Conteúdo Aba 1: Usuários */}
      {activeTab === "usuarios" ? (
        <section className="space-y-4">
          {usersError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{usersError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadUsers()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar novamente
              </button>
            </div>
          ) : null}

          {usersLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
              Carregando usuários cadastrados...
            </div>
          ) : users.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
              Nenhum usuário cadastrado.
            </div>
          ) : (
            <>
              {/* Tabela Desktop */}
              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th scope="col" className="px-4 py-3.5">
                          Nome
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          E-mail
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          Perfil
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          Status
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          Criado em
                        </th>
                        <th scope="col" className="px-4 py-3.5 text-right">
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {users.map((u) => {
                        const isSelf = currentUser?.id === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 font-semibold text-slate-900">
                              {u.name}
                              {isSelf ? (
                                <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                                  Você
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              {u.email}
                            </td>
                            <td className="px-4 py-3.5">
                              <StatusBadge kind="role" value={u.role} />
                            </td>
                            <td className="px-4 py-3.5">
                              <StatusBadge
                                label={u.active ? "Ativo" : "Inativo"}
                                colorClass={
                                  u.active
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-slate-100 text-slate-600 border-slate-300"
                                }
                              />
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums">
                              {formatDateBR(u.createdAt)}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditUserModal(u)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>Editar</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isSelf}
                                  title={
                                    isSelf
                                      ? "Você não pode desativar sua própria conta"
                                      : u.active
                                      ? "Desativar usuário"
                                      : "Reativar usuário"
                                  }
                                  onClick={() => {
                                    setToggleError(null);
                                    setToggleTarget(u);
                                  }}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                    u.active
                                      ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  }`}
                                >
                                  {u.active ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5" />
                                      <span>Desativar</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      <span>Ativar</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Cards Mobile */}
              <div className="md:hidden space-y-3">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900">
                            {u.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {u.email}
                          </div>
                        </div>
                        <StatusBadge
                          label={u.active ? "Ativo" : "Inativo"}
                          colorClass={
                            u.active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-300"
                          }
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <StatusBadge kind="role" value={u.role} />
                        <span className="text-slate-500 tabular-nums">
                          Criado em {formatDateBR(u.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => {
                            setToggleError(null);
                            setToggleTarget(u);
                          }}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-45 ${
                            u.active
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {u.active ? "Desativar" : "Ativar"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : (
        /* Conteúdo Aba 2: Backup e Exportação */
        <section className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <DatabaseBackup className="h-4 w-4 text-blue-700" />
                <span>Cópia de Segurança SQLite (.db)</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Gera uma cópia íntegra do banco de dados em{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                  backups/
                </code>{" "}
                pronta para arquivamento externo. Backups automáticos também são gravados antes da conclusão de revisões.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>Exportação do Plano Vigente (CSV)</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Baixe a planilha completa com todas as unidades e linhas ativas do PDT (formato UTF-8 com separador{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                  ;
                </code>{" "}
                compatível com Excel).
              </p>
            </div>
          </div>

          {backupSuccess ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{backupSuccess}</span>
            </div>
          ) : null}

          {backupsError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{backupsError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadBackups()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recarregar
              </button>
            </div>
          ) : null}

          {backupsLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
              Carregando histórico de backups...
            </div>
          ) : backups.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                Nenhum arquivo de backup encontrado
              </p>
              <p className="text-xs text-slate-500">
                Clique em &ldquo;Gerar Backup Agora&rdquo; para criar o primeiro arquivo em{" "}
                <code>backups/*.db</code>.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th scope="col" className="px-4 py-3.5">
                          Arquivo
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          Motivo
                        </th>
                        <th scope="col" className="px-4 py-3.5 text-right">
                          Tamanho
                        </th>
                        <th scope="col" className="px-4 py-3.5">
                          Data / Hora
                        </th>
                        <th scope="col" className="px-4 py-3.5 text-right">
                          Download
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {backups.map((b) => (
                        <tr key={b.filename} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-900">
                            {b.filename}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {b.reason}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right text-xs text-slate-600 tabular-nums">
                            {formatBytes(b.sizeBytes)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                            {formatDateTimeBR(b.createdAt)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <a
                              href={`/api/backup/download?file=${encodeURIComponent(
                                b.filename
                              )}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Baixar .db</span>
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {backups.map((b) => (
                  <div
                    key={b.filename}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
                  >
                    <div className="font-mono text-xs font-semibold text-slate-900 break-all">
                      {b.filename}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {b.reason}
                      </span>
                      <span className="tabular-nums">
                        {formatBytes(b.sizeBytes)} · {formatDateTimeBR(b.createdAt)}
                      </span>
                    </div>
                    <a
                      href={`/api/backup/download?file=${encodeURIComponent(
                        b.filename
                      )}`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar .db</span>
                    </a>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Modal Criar / Editar Usuário */}
      {userModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
          onClick={() => {
            if (!userSaving) setUserModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  {editingUser ? (
                    <Pencil className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </div>
                <h2
                  id="user-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {editingUser ? "Editar Usuário" : "Novo Usuário"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                disabled={userSaving}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="user-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Nome completo <span className="text-rose-600">*</span>
                </label>
                <input
                  id="user-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  disabled={userSaving}
                  placeholder="Ex.: Maria Silva"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-email"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  E-mail corporativo <span className="text-rose-600">*</span>
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  disabled={userSaving}
                  placeholder="nome@pdt.gov.br"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-role"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Perfil de acesso <span className="text-rose-600">*</span>
                </label>
                <select
                  id="user-role"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as Role)}
                  disabled={userSaving}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  {editingUser ? "Redefinir senha (opcional)" : "Senha inicial"}{" "}
                  {!editingUser ? <span className="text-rose-600">*</span> : null}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="user-password"
                    type="password"
                    required={!editingUser}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    disabled={userSaving}
                    placeholder={
                      editingUser
                        ? "Deixe em branco para manter a senha atual"
                        : "Mínimo de 6 caracteres"
                    }
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>
              </div>

              {editingUser && currentUser?.id === editingUser.id ? null : (
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    disabled={userSaving}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <span>Usuário ativo (pode fazer login)</span>
                </label>
              )}

              {userModalError ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {userModalError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  disabled={userSaving}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={userSaving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {userSaving ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Confirmar Ativar/Desativar */}
      <ConfirmModal
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.active
            ? "Desativar conta de usuário"
            : "Reativar conta de usuário"
        }
        description={
          toggleTarget ? (
            <p>
              Tem certeza que deseja{" "}
              <strong>{toggleTarget.active ? "desativar" : "reativar"}</strong>{" "}
              o acesso de <strong>{toggleTarget.name}</strong> (
              {toggleTarget.email})?
            </p>
          ) : null
        }
        confirmLabel={toggleTarget?.active ? "Desativar" : "Reativar"}
        variant={toggleTarget?.active ? "danger" : "primary"}
        loading={toggleLoading}
        error={toggleError}
        onCancel={() => setToggleTarget(null)}
        onConfirm={() => void handleConfirmToggleActive()}
      />
    </div>
  );
}
