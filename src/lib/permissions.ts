import type { Role, SessionUser, StatusRevisao } from "@/types/constants";
import { ROLES } from "@/types/constants";

export type RoleSubject =
  | Role
  | Pick<SessionUser, "role">
  | { role: string }
  | string
  | null
  | undefined;

function extractRole(subject: RoleSubject): Role | null {
  if (!subject) return null;
  const raw = typeof subject === "string" ? subject : subject.role;
  return (ROLES as readonly string[]).includes(raw) ? (raw as Role) : null;
}

const OPEN_REVISION_STATUSES: readonly string[] = ["EM_ELABORACAO", "DEVOLVIDA_SETOR"];
const RETURNABLE_REVISION_STATUSES: readonly string[] = ["AGUARDANDO_RESPOSTA", "EM_COMPARACAO"];
const POST_LOCK_STATUSES: readonly string[] = ["AGUARDANDO_RESPOSTA", "EM_COMPARACAO"];

/** Analista and Diretor: create users, edit them and reset passwords. */
export function canManageUsers(subject: RoleSubject): boolean {
  const role = extractRole(subject);
  return role === "ANALISTA" || role === "DIRETOR";
}

/** Analista only: triggers and downloads manual SQLite backups. */
export function canManageBackups(subject: RoleSubject): boolean {
  return extractRole(subject) === "ANALISTA";
}

/** Analista and Diretor: create, edit, and archive health units. */
export function canManageUnit(subject: RoleSubject): boolean {
  const role = extractRole(subject);
  return role === "ANALISTA" || role === "DIRETOR";
}

/** Analista and Diretor: full CRUD over PDT lines (value, custeio, description, archive). */
export function canCreateEditLinhaFull(subject: RoleSubject): boolean {
  const role = extractRole(subject);
  return role === "ANALISTA" || role === "DIRETOR";
}

/** All authenticated roles can update contracting metadata fields on PDT lines. */
export function canEditLinhaContractFields(subject: RoleSubject): boolean {
  return extractRole(subject) !== null;
}

/** Analista and Diretor: initiate new PDT revisions (blocked for REVISOR). */
export function canStartRevision(subject: RoleSubject): boolean {
  const role = extractRole(subject);
  return role === "ANALISTA" || role === "DIRETOR";
}

/** Returns true when the subject belongs to the Setor de Revisão e Contratos. */
export function isRevisaoSetor(subject: RoleSubject): boolean {
  return extractRole(subject) === "REVISOR";
}

/** All authenticated roles can edit revisions while open (EM_ELABORACAO or DEVOLVIDA_SETOR). */
export function canEditOpenRevision(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string
): boolean {
  if (extractRole(subject) === null) return false;
  if (statusRevisao === undefined) return true;
  return OPEN_REVISION_STATUSES.includes(statusRevisao);
}

/** Analista and Diretor: edit revision header metadata while open (blocked for REVISOR). */
export function canEditRevisionHeader(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string
): boolean {
  const role = extractRole(subject);
  if (role !== "ANALISTA" && role !== "DIRETOR") return false;
  if (statusRevisao === undefined) return true;
  return OPEN_REVISION_STATUSES.includes(statusRevisao);
}

/** All authenticated roles can finalize/submit an open revision for response. */
export function canSubmitRevision(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string
): boolean {
  if (extractRole(subject) === null) return false;
  if (statusRevisao === undefined) return true;
  return OPEN_REVISION_STATUSES.includes(statusRevisao);
}

/** Analista and Diretor: register sending the revision to GCG while AGUARDANDO_RESPOSTA and not yet sent. */
export function canSendToGcg(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string,
  dataEnvioGcg?: Date | string | null
): boolean {
  const role = extractRole(subject);
  if (role !== "ANALISTA" && role !== "DIRETOR") return false;
  if (statusRevisao !== undefined && statusRevisao !== "AGUARDANDO_RESPOSTA") {
    return false;
  }
  return !dataEnvioGcg;
}

/** All authenticated roles can register return outcomes once a revision has been submitted (and sent to GCG when AGUARDANDO_RESPOSTA). */
export function canRegisterReturn(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string,
  dataEnvioGcg?: Date | string | null
): boolean {
  if (extractRole(subject) === null) return false;
  if (statusRevisao === undefined) return true;
  if (!RETURNABLE_REVISION_STATUSES.includes(statusRevisao)) return false;
  if (statusRevisao === "AGUARDANDO_RESPOSTA" && dataEnvioGcg !== undefined) {
    return Boolean(dataEnvioGcg);
  }
  return true;
}

/** All authenticated roles can conclude a submitted/compared revision and apply approved updates. */
export function canConcludeRevision(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string
): boolean {
  if (extractRole(subject) === null) return false;
  if (statusRevisao === undefined) return true;
  return RETURNABLE_REVISION_STATUSES.includes(statusRevisao);
}

/** Analista exclusively: post-lock "Corrigir" or "Devolver para o setor" while awaiting return or comparing (blocked once CONCLUIDA). */
export function canPostLockCorrectOrReturn(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string
): boolean {
  if (extractRole(subject) !== "ANALISTA") return false;
  if (statusRevisao === undefined) return true;
  return POST_LOCK_STATUSES.includes(statusRevisao);
}

/** Analista exclusively: return revision to sector while AGUARDANDO_RESPOSTA or EM_COMPARACAO and not yet sent to GCG. */
export function canPostLockReturnToSector(
  subject: RoleSubject,
  statusRevisao?: StatusRevisao | string,
  dataEnvioGcg?: Date | string | null
): boolean {
  if (extractRole(subject) !== "ANALISTA") return false;
  if (statusRevisao !== undefined && !POST_LOCK_STATUSES.includes(statusRevisao)) {
    return false;
  }
  return !dataEnvioGcg;
}

/** Returns true when the subject has the executive Diretor role. */
export function isDirector(subject: RoleSubject): boolean {
  return extractRole(subject) === "DIRETOR";
}

/** Returns true for any valid authenticated role (internal total read transparency). */
export function canReadAll(subject: RoleSubject): boolean {
  return extractRole(subject) !== null;
}
