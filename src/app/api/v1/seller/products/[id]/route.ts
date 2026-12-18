import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, clientCtx, currentUser, handleError, readJson } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { setOwnStatus, updateProduct } from "@/server/services/products";

type P = { params: Promise<{ id: string }> };
export async function PUT(req: NextRequest, { params }: P) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "products:manage_own");
    const p = updateProduct(getDb(), u, Number((await params).id), await readJson(req), clientCtx(req));
    return NextResponse.json({ product: p, message: "Produto salvo." });
  } catch (e) { return handleError(e); }
}
/** Desativar, reativar ou excluir (arquivar). */
export async function POST(req: NextRequest, { params }: P) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "products:manage_own");
    const body = (await readJson(req)) as { status?: unknown };
    setOwnStatus(getDb(), u, Number((await params).id), body.status, clientCtx(req));
    return NextResponse.json({ message: "Produto atualizado." });
  } catch (e) { return handleError(e); }
}
