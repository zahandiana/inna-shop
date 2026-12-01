/** Servește imaginile încărcate din admin (din UPLOAD_DIR). */
import { readFile } from "node:fs/promises";
import { safeUploadPath } from "@/lib/admin/media";

const TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
  gif: "image/gif",
};

export async function GET(_req: Request, ctx: RouteContext<"/media/[...path]">) {
  const { path: parts } = await ctx.params;
  const rel = parts.join("/");
  const ext = rel.split(".").pop()?.toLowerCase() ?? "";
  const full = TYPES[ext] ? safeUploadPath(rel) : null;
  if (!full) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(full);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": TYPES[ext],
        // Numele fișierelor conțin un sufix aleator, deci pot fi păstrate în cache permanent.
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
