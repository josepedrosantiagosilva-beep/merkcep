import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { assertSameOrigin, currentUser, handleError } from "@/server/http/api";
import { requirePermission } from "@/server/services/rbac";
import { uploadProductImage } from "@/server/services/products";
import { readFileField } from "@/server/http/files";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const u = requirePermission(await currentUser(), "products:manage_own");
    const file = uploadProductImage(getDb(), u, Number((await params).id), await readFileField(req));
    return NextResponse.json({ file, message: "Imagem enviada." }, { status: 201 });
  } catch (e) { return handleError(e); }
}
