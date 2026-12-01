import "server-only";
import path from "node:path";

/** Folderul în care se salvează imaginile încărcate din admin (în afara /public). */
export const UPLOAD_DIR = path.resolve(
  /* turbopackIgnore: true */ process.cwd(),
  process.env.UPLOAD_DIR ?? "storage/uploads",
);

/** Rezolvă o cale relativă în UPLOAD_DIR, refuzând orice încercare de a ieși din folder. */
export function safeUploadPath(rel: string): string | null {
  const full = path.resolve(UPLOAD_DIR, rel);
  return full.startsWith(UPLOAD_DIR + path.sep) ? full : null;
}
