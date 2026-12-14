"use server";

import { redirect } from "next/navigation";

import { isDevSqlite } from "@/lib/dev/mode";
import { destroyDevSession } from "@/lib/dev/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function logoutAction() {
  if (isDevSqlite()) {
    await destroyDevSession();
    redirect("/login");
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
