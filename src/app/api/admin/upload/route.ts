/**
 * Încărcare imagini din admin: verifică sesiunea, convertește în WebP (max. 1600 px)
 * și salvează în UPLOAD_DIR/AAAA/LL/. Răspunde cu URL-ul public: /media/AAAA/LL/nume.webp
 */
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo } from "sharp";
import { safeUploadPath } from "@/lib/admin/media";
import { slugify } from "@/lib/admin/text";
import { getAdmin } from "@/lib/auth/session";

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

export async function POST(request: Request) {
  const admin = await getAdmin();
  if (!admin || admin.role === "orders") {
    return Response.json({ error: "Neautorizat." }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return Response.json({ error: "Lipsește fișierul." }, { status: 400 });
  if (!ALLOWED.has(file.type)) {
    return Response.json({ error: "Format acceptat: JPG, PNG, WebP, AVIF." }, { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "Imaginea depășește 15 MB." }, { status: 413 });
  }

  let output: Buffer;
  let meta: OutputInfo;
  try {
    const result = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50e6 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    output = result.data;
    meta = result.info;
  } catch {
    return Response.json({ error: "Fișierul nu este o imagine validă." }, { status: 422 });
  }

  const now = new Date();
  const dir = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const base = slugify(path.parse(file.name).name).slice(0, 60) || "imagine";
  const rel = `${dir}/${base}-${randomBytes(4).toString("hex")}.webp`;
  const dest = safeUploadPath(rel);
  if (!dest) return Response.json({ error: "Cale invalidă." }, { status: 400 });

  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, output);

  return Response.json({ url: `/media/${rel}`, width: meta.width, height: meta.height });
}
