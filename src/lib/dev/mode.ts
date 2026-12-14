/**
 * Modo de base de datos local para desarrollo.
 *
 * `npm run dev` arranca Next con DEV_DB=sqlite y usa un archivo SQLite en
 * `.data/loanmanager.db`. El build/start de producción sigue usando Supabase.
 */

export const DEV_COOKIE = "lm_dev_session";

export function isDevSqlite(): boolean {
  return process.env.DEV_DB === "sqlite";
}
