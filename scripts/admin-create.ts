/**
 * Creează (sau resetează parola unui) cont de administrator.
 *
 *   npm run admin:create -- diana@innashop.ro "Diana" owner
 *
 * Parola se cere interactiv și nu apare pe ecran.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import readline from "node:readline";
import { Writable } from "node:stream";
import { db, pool, schema } from "../src/db";
import { hashPassword, passwordProblem } from "../src/lib/auth/password";

function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    muted = hidden;
  });
}

async function main() {
  const [emailArg, nameArg, roleArg] = process.argv.slice(2);
  const email = (emailArg ?? (await ask("E-mail: "))).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("E-mail invalid.");
  const name = (nameArg ?? (await ask("Nume: "))).trim() || email;
  const role = (roleArg ?? "owner") as "owner" | "editor" | "orders";
  if (!["owner", "editor", "orders"].includes(role))
    throw new Error("Rol invalid (owner, editor, orders).");

  const password = process.env.ADMIN_PASSWORD ?? (await ask("Parolă (min. 12 caractere): ", true));
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  if (!process.env.ADMIN_PASSWORD) {
    const again = await ask("Repetă parola: ", true);
    if (again !== password) throw new Error("Parolele nu coincid.");
  }

  const passwordHash = await hashPassword(password);
  const existing = await db.query.adminUsers.findFirst({
    where: eq(schema.adminUsers.email, email),
  });
  if (existing) {
    await db
      .update(schema.adminUsers)
      .set({ passwordHash, name, role, active: true })
      .where(eq(schema.adminUsers.id, existing.id));
    // Parolă nouă → închidem toate sesiunile vechi.
    await db.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, existing.id));
    console.log(`✓ Contul ${email} a fost actualizat (rol: ${role}).`);
  } else {
    await db.insert(schema.adminUsers).values({ email, name, role, passwordHash });
    console.log(`✓ Cont creat: ${email} (rol: ${role}). Intră pe /admin/login/`);
  }
}

main()
  .catch((e) => {
    console.error(`✗ ${(e as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
