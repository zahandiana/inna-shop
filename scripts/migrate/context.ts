import type { Db } from "../../src/db";
import type { WpClient, WpEnv } from "./wp-client";

export type MigrateOptions = {
  /** Limitează numărul de înregistrări per pas (pentru teste rapide). */
  limit?: number;
  /** Descarcă fișierele media în MEDIA_DIR (altfel doar le înregistrează). */
  downloadMedia: boolean;
  /** Migrează și notițele comenzilor (o cerere în plus per comandă). */
  withOrderNotes: boolean;
  mediaDir: string;
};

export type Ctx = {
  db: Db;
  wp: WpClient;
  env: WpEnv;
  opts: MigrateOptions;
};

export type StepResult = Record<string, number>;
export type Step = (ctx: Ctx) => Promise<StepResult>;

/** Iterează un endpoint respectând `--limit`. */
export async function* limited<T>(iter: AsyncGenerator<T>, limit?: number) {
  let i = 0;
  for await (const item of iter) {
    if (limit !== undefined && i++ >= limit) return;
    yield item;
  }
}
