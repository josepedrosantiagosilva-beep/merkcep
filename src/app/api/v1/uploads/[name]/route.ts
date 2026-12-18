import { NextResponse, type NextRequest } from "next/server";
import { readImage } from "@/server/services/uploads";

export async function GET(_: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const img = readImage((await params).name);
  if (!img) return new NextResponse("Não encontrado", { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: { "Content-Type": img.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
