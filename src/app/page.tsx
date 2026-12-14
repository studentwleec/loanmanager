import { redirect } from "next/navigation";

import { isDevSqlite } from "@/lib/dev/mode";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function HomePage() {
  if (isDevSqlite()) redirect("/dashboard");
  const env = getSupabaseEnv();
  redirect(env.configured ? "/dashboard" : "/setup");
}
