import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError } from "@/server/http/api";
import { AppError } from "@/server/errors";
import { requirePermission } from "@/server/services/rbac";
import { setStoreMedia } from "@/server/services/store";
import { readFileField } from "@/server/http/files";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "store:manage_own");
    const kind = req.nextUrl.searchParams.get("kind");
    if (kind !== "logo" && kind !== "cover") throw new AppError(422, "validation", "Tipo de imagem inválido.");
    const file = setStoreMedia(getDb(), u, kind, await readFileField(req));
    return NextResponse.json({ file, message: "Imagem atualizada." });
  } catch (e) { return handleError(e); }
}
