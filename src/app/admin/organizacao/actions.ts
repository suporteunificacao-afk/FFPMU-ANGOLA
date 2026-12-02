"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ANGOLA_PROVINCES } from "@/lib/provinces";

async function getContext() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("church_id,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active || !profile.church_id) redirect("/setup");
  return { supabase, churchId: profile.church_id };
}

export async function initializeNationalProvinces() {
  const { supabase, churchId } = await getContext();
  const { data: existing, error: readError } = await supabase
    .from("regions")
    .select("name")
    .eq("church_id", churchId);

  if (readError) redirect("/admin/organizacao?error=provinces");
  const existingNames = new Set((existing ?? []).map((item) => item.name));
  const missing = ANGOLA_PROVINCES.filter((province) => !existingNames.has(province.name));

  if (missing.length > 0) {
    const { error } = await supabase.from("regions").upsert(
      missing.map((province) => ({
        church_id: churchId,
        name: province.name,
        code: province.code,
        is_active: true,
      })),
      { onConflict: "church_id,name", ignoreDuplicates: true },
    );
    if (error) redirect("/admin/organizacao?error=provinces");
  }

  revalidatePath("/admin/organizacao");
  redirect("/admin/organizacao?initialized=1");
}

export async function createLocalChurch(formData: FormData) {
  const { supabase, churchId } = await getContext();
  const provinceId = String(formData.get("province_id") ?? "");
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const address = String(formData.get("address") ?? "").trim() || null;

  if (!provinceId || name.length < 2 || name.length > 120 || (address && address.length > 240)) {
    redirect("/admin/organizacao?error=local");
  }

  const { data: province } = await supabase
    .from("regions")
    .select("id")
    .eq("id", provinceId)
    .eq("church_id", churchId)
    .eq("is_active", true)
    .maybeSingle();

  if (!province) redirect("/admin/organizacao?error=local");

  const { error } = await supabase.from("branches").insert({
    church_id: churchId,
    region_id: provinceId,
    name,
    address,
    is_active: true,
  });

  if (error) redirect("/admin/organizacao?error=save");
  revalidatePath("/admin/organizacao");
  revalidatePath("/admin");
  redirect("/admin/organizacao?created=church");
}

export async function assignLocalChurchProvince(formData: FormData) {
  const { supabase, churchId } = await getContext();
  const branchId = String(formData.get("branch_id") ?? "");
  const provinceId = String(formData.get("province_id") ?? "");

  if (!branchId || !provinceId) redirect("/admin/organizacao?error=local");

  const [{ data: branch }, { data: province }] = await Promise.all([
    supabase.from("branches").select("id").eq("id", branchId).eq("church_id", churchId).maybeSingle(),
    supabase.from("regions").select("id").eq("id", provinceId).eq("church_id", churchId).maybeSingle(),
  ]);

  if (!branch || !province) redirect("/admin/organizacao?error=local");

  const { error } = await supabase
    .from("branches")
    .update({ region_id: provinceId })
    .eq("id", branchId)
    .eq("church_id", churchId);

  if (error) redirect("/admin/organizacao?error=save");
  revalidatePath("/admin/organizacao");
  revalidatePath("/admin");
  redirect("/admin/organizacao?updated=1");
}

export async function setLocalChurchActive(formData: FormData) {
  const { supabase, churchId } = await getContext();
  const branchId = String(formData.get("branch_id") ?? "");
  const isActive = formData.get("is_active") === "true";

  if (!branchId) redirect("/admin/organizacao?error=local");

  const { error } = await supabase
    .from("branches")
    .update({ is_active: isActive })
    .eq("id", branchId)
    .eq("church_id", churchId);

  if (error) redirect("/admin/organizacao?error=save");
  revalidatePath("/admin/organizacao");
  redirect("/admin/organizacao?updated=1");
}
