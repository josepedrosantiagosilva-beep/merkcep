import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError, readJson } from "@/server/http/api";
import { requirePermission, requireUser } from "@/server/services/rbac";
import * as users from "@/server/repositories/users";

export async function GET() {
  try {
    const user = requireUser(await currentUser());
    const profile = users.getProfile(getDb(), user.id);
    return NextResponse.json({ user, profile: { phone: profile?.phone ?? null } });
  } catch (e) {
    return handleError(e);
  }
}

const patchSchema = z.object({
  fullName: z.string().trim().min(3, "Informe seu nome completo.").max(120).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = requirePermission(await currentUser(), "account:manage_own");
    users.updateProfile(getDb(), user.id, patchSchema.parse(await readJson(req)));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
