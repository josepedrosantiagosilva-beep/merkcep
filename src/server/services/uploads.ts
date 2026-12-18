import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AppError } from "../errors";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const EXT = { jpeg: "jpg", png: "png", webp: "webp" } as const;
export const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const uploadDir = () => path.resolve(process.env.UPLOAD_DIR ?? "./data/uploads");

/** Identifica o tipo pelos bytes (não confia no nome nem no Content-Type enviados). */
export function detectImageType(b: Buffer): keyof typeof EXT | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export function saveImage(buf: Buffer): string {
  if (buf.length === 0) throw new AppError(422, "empty_file", "Arquivo vazio.");
  if (buf.length > MAX_IMAGE_BYTES) throw new AppError(413, "too_large", "A imagem pode ter no máximo 2 MB.");
  const type = detectImageType(buf);
  if (!type) throw new AppError(415, "bad_image", "Envie uma imagem JPG, PNG ou WebP.");
  const name = `${crypto.randomBytes(16).toString("hex")}.${EXT[type]}`;
  fs.mkdirSync(uploadDir(), { recursive: true });
  fs.writeFileSync(path.join(uploadDir(), name), buf, { mode: 0o640 });
  return name;
}

export function removeImageFile(name: string | null | undefined) {
  if (!name || !/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(name)) return;
  fs.rmSync(path.join(uploadDir(), name), { force: true });
}

export function readImage(name: string): { data: Buffer; mime: string } | null {
  const m = /^[a-f0-9]{32}\.(jpg|png|webp)$/.exec(name);
  if (!m) return null;
  const file = path.join(uploadDir(), name);
  if (!fs.existsSync(file)) return null;
  return { data: fs.readFileSync(file), mime: MIME[m[1]] };
}
