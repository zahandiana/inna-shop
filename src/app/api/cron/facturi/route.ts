/**
 * Reîncercarea facturilor refuzate. Apelat periodic (ex. la 15 minute) de un cron
 * extern sau de platforma de hosting, cu header-ul Authorization: Bearer <CRON_SECRET>.
 */
import { timingSafeEqual } from "node:crypto";
import { retryFailedInvoices } from "@/lib/invoicing";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Neautorizat", { status: 401 });
  return Response.json(await retryFailedInvoices());
}
