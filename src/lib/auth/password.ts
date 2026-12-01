/**
 * Parole: scrypt (din Node, fără dependențe), sare aleatoare per utilizator.
 * Format salvat: "scrypt$<N>$<salt hex>$<hash hex>".
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const N = 2 ** 15;
const PARAMS = { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, KEYLEN, PARAMS);
  return `scrypt$${N}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(
    password.normalize("NFKC"),
    Buffer.from(saltHex, "hex"),
    expected.length,
    {
      ...PARAMS,
      N: Number(n),
    },
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Reguli minime pentru parolele de admin. Întoarce mesajul de eroare sau null. */
export function passwordProblem(password: string): string | null {
  if (password.length < 12) return "Parola trebuie să aibă cel puțin 12 caractere.";
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password))
    return "Parola trebuie să conțină și litere, și cifre.";
  return null;
}
