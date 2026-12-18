import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { cookies } from "next/headers";
import { AppError } from "../errors";
import { getDb } from "@/lib/db/client";
import { getSessionUser, type Ctx, type SessionUser } from "../services/auth";

export const SESSION_COOKIE = "merkcep_session";

export function clientCtx(req: NextRequest): Ctx {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return { ip: fwd || req.headers.get("x-real-ip") || null, userAgent: req.headers.get("user-agent") };
}

/** Proteção CSRF: requisições que alteram dados precisam vir da própria origem. */
export function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    throw new AppError(403, "bad_origin", "Origem da requisição não permitida.");
  }
}

export function setSessionCookie(res: NextResponse, token: string, expiresAt: string) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getSessionUser(getDb(), token);
}

export function handleError(e: unknown): NextResponse {
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    return NextResponse.json({ error: { code: "validation", message: "Revise os campos destacados.", fields } }, { status: 422 });
  }
  if (e instanceof AppError) {
    return NextResponse.json({ error: { code: e.code, message: e.message, fields: e.fields } }, { status: e.status });
  }
  console.error("[api] erro inesperado", e);
  return NextResponse.json({ error: { code: "internal", message: "Algo deu errado. Tente novamente em instantes." } }, { status: 500 });
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "bad_json", "Corpo da requisição inválido.");
  }
}
