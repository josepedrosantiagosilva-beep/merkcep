import type { NextRequest } from "next/server";
import { AppError } from "../errors";
import { MAX_IMAGE_BYTES } from "../services/uploads";

/** Lê o campo "file" de um multipart, recusando corpos grandes antes de carregar. */
export async function readFileField(req: NextRequest): Promise<Buffer> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_IMAGE_BYTES + 64 * 1024) throw new AppError(413, "too_large", "A imagem pode ter no máximo 2 MB.");
  let form: FormData;
  try { form = await req.formData(); } catch { throw new AppError(400, "bad_form", "Envio inválido."); }
  const f = form.get("file");
  if (!(f instanceof File)) throw new AppError(422, "validation", "Selecione uma imagem.");
  return Buffer.from(await f.arrayBuffer());
}
