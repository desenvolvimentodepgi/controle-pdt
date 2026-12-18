"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { ROLE_LABELS } from "@/lib/format";
import { DEFAULT_PASSWORD, ROLES, type Role } from "@/types/constants";

export interface UsuarioFormModalUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  cargo?: string | null;
  active: boolean;
}

export interface UsuarioFormModalProps {
  editingUser: UsuarioFormModalUser | null;
  currentUserId?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function UsuarioFormModal({
  editingUser,
  currentUserId,
  onClose,
  onSaved,
}: UsuarioFormModalProps) {
  const [formName, setFormName] = useState(editingUser?.name ?? "");
  const [formEmail, setFormEmail] = useState(editingUser?.email ?? "");
  const [formRole, setFormRole] = useState<Role>(editingUser?.role ?? "REVISOR");
  const [formCargo, setFormCargo] = useState(editingUser?.cargo ?? "");
  const [formActive, setFormActive] = useState(editingUser?.active ?? true);
  const [userSaving, setUserSaving] = useState(false);
  const [userModalError, setUserModalError] = useState<string | null>(null);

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

    setUserSaving(true);
    try {
      const endpoint = editingUser
        ? `/api/users/${editingUser.id}`
        : "/api/users";
      const method = editingUser ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          cargo: formCargo.trim(),
          role: formRole,
          active: formActive,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "Não foi possível salvar o usuário.");
      }

      onClose();
      await onSaved();
    } catch (err) {
      setUserModalError(
        err instanceof Error ? err.message : "Erro ao salvar usuário."
      );
    } finally {
      setUserSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-modal-title"
      onClick={() => {
        if (!userSaving) onClose();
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
            onClick={onClose}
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
              placeholder="usuario@emserh.ma.gov.br"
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
              htmlFor="user-cargo"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
            >
              Cargo
            </label>
            <input
              id="user-cargo"
              type="text"
              value={formCargo}
              onChange={(e) => setFormCargo(e.target.value)}
              disabled={userSaving}
              placeholder="Ex.: Gerente de Planejamento"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          {!editingUser ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              A senha inicial será a senha padrão{" "}
              <strong>{DEFAULT_PASSWORD}</strong>. No primeiro acesso, o
              usuário será obrigado a cadastrar uma nova senha.
            </p>
          ) : null}

          {editingUser && currentUserId === editingUser.id ? null : (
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
              onClick={onClose}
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
  );
}
