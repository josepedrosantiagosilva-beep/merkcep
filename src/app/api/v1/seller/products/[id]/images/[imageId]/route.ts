import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { removeProductImage } from "@/server/services/products";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "products:manage_own");
    const p = await params;
    removeProductImage(getDb(), u, Number(p.id), Number(p.imageId));
    return NextResponse.json({ message: "Imagem removida." });
  } catch (e) { return handleError(e); }
}
