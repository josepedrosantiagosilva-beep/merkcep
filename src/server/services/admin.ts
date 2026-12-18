import type { Db } from "@/lib/db/client";
import { AppError } from "../errors";
import * as users from "../repositories/users";
import * as sessions from "../repositories/sessions";
import { audit } from "../repositories/security-logs";
import type { SessionUser } from "./auth";

export function changeUserStatus(db: Db, actor: SessionUser, targetId: number, status: "active" | "blocked", ip?: string | null) {
  if (actor.id === targetId) throw new AppError(400, "self_action", "Você não pode bloquear a própria conta.");
  const roles = users.getRoles(db, targetId);
  if (roles.length === 0) throw new AppError(404, "not_found", "Usuário não encontrado.");
  db.transaction(() => {
    users.setStatus(db, targetId, status);
    if (status === "blocked") sessions.deleteSessionsOfUser(db, targetId);
    audit(db, { actorUserId: actor.id, action: `admin.user_${status}`, entity: "user", entityId: targetId, ip });
  });
}
