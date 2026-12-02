"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const path = "/admin/pastoral";
const text = (formData: FormData, key: string, max = 2000) => {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

async function context() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles")
    .select("church_id,branch_id,is_active").eq("id", user.id).maybeSingle();
  if (!profile?.is_active) redirect("/login");
  if (!profile.church_id) redirect("/setup");
  return { supabase, user, profile };
}

export async function createPastoralRecord(formData: FormData) {
  const { supabase, user, profile } = await context();
  const memberId = text(formData, "member_id", 64);
  const type = text(formData, "record_type", 30);
  const date = text(formData, "record_date", 10);
  const title = text(formData, "title", 160);
  const notes = text(formData, "notes", 5000);
  const nextDate = text(formData, "next_follow_up_at", 10);
  if (!memberId || !["visita", "telefonema", "aconselhamento", "oracao", "outro"].includes(type) ||
      !validDate(date) || title.length < 2 || (nextDate && !validDate(nextDate))) {
    redirect(path + "?error=invalid");
  }
  const { data: member } = await supabase.from("members")
    .select("id,branch_id").eq("id", memberId).eq("church_id", profile.church_id).maybeSingle();
  if (!member) redirect(path + "?error=member");
  const { error } = await supabase.from("pastoral_records").insert({
    church_id: profile.church_id,
    branch_id: member.branch_id,
    member_id: member.id,
    record_type: type,
    record_date: date,
    title,
    notes: notes || null,
    next_follow_up_at: nextDate || null,
    responsible_user_id: user.id,
    created_by: user.id,
  });
  if (error) redirect(path + "?error=save");
  revalidatePath(path);
  revalidatePath("/admin/relatorios");
  redirect(path + "?created=1");
}

export async function updatePastoralRecord(formData: FormData) {
  const { supabase, user, profile } = await context();
  const id = text(formData, "record_id", 64);
  const date = text(formData, "record_date", 10);
  const title = text(formData, "title", 160);
  const notes = text(formData, "notes", 5000);
  const nextDate = text(formData, "next_follow_up_at", 10);
  if (!id || !validDate(date) || title.length < 2 || (nextDate && !validDate(nextDate))) {
    redirect(path + "?error=invalid");
  }
  const { data, error } = await supabase.from("pastoral_records").update({
    record_date: date, title, notes: notes || null,
    next_follow_up_at: nextDate || null, updated_at: new Date().toISOString(),
  }).eq("id", id).eq("church_id", profile.church_id).select("id").maybeSingle();
  if (error || !data) redirect(path + "?error=save");
  revalidatePath(path);
  redirect(path + "?updated=1");
}
