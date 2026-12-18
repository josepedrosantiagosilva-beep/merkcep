import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { handleError } from "@/server/http/api";
import { suggest } from "@/server/repositories/search";

export async function GET(req: NextRequest) {
  try { return NextResponse.json({ items: suggest(getDb(), req.nextUrl.searchParams.get("q") ?? "") }); }
  catch (e) { return handleError(e); }
}
