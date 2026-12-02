import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createPastoralRecord, updatePastoralRecord } from "./actions";

const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800";
const button = "rounded-lg bg-[#142b4a] px-4 py-2.5 text-sm font-semibold text-white";
type Params = { created?: string; updated?: string; error?: string };

export default async function PastoralPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("church_id,is_active").eq("id", user.id).maybeSingle();
  if (!profile?.is_active) redirect("/login");
  if (!profile.church_id) redirect("/setup");

  const { data: assignments } = await supabase.from("role_assignments").select("role_id").eq("user_id", user.id).eq("church_id", profile.church_id);
  const roleIds = (assignments ?? []).map(item => item.role_id);
  let canRead = false, canManage = false;
  if (roleIds.length) {
    const { data } = await supabase.from("role_permissions").select("permissions!inner(permission_key)")
      .in("role_id", roleIds).in("permissions.permission_key", ["pastoral.read","pastoral.manage"]);
    const keys = (data ?? []).map(item => (item.permissions as unknown as { permission_key: string } | null)?.permission_key);
    canRead = keys.includes("pastoral.read") || keys.includes("pastoral.manage");
    canManage = keys.includes("pastoral.manage");
  }
  if (!canRead) return <main className="mx-auto max-w-4xl space-y-3"><p className="text-sm font-medium text-amber-700">Área confidencial</p><h1 className="text-3xl font-semibold text-[#142b4a]">Acompanhamento pastoral</h1><div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">A tua conta ainda não tem autorização para consultar os registos pastorais. Solicita ao administrador principal a permissão “pastoral.read”. Nenhum registo confidencial foi carregado.</div></main>;

  const [{ data: members, error: membersError }, { data: records, error: recordsError }] = await Promise.all([
    supabase.from("members").select("id,full_name,member_code").eq("church_id", profile.church_id).order("full_name").limit(500),
    supabase.from("pastoral_records").select("id,member_id,record_type,record_date,title,notes,next_follow_up_at,members!inner(full_name)")
      .eq("church_id", profile.church_id).order("record_date", { ascending: false }).limit(300),
  ]);
  const rows = records ?? [];
  const today = new Date().toISOString().slice(0,10);
  const upcoming = rows.filter(row => row.next_follow_up_at && row.next_follow_up_at >= today).length;
  const types: Record<string,string> = { visita:"Visita", telefonema:"Telefonema", aconselhamento:"Aconselhamento", oracao:"Oração", outro:"Outro" };

  return <main className="mx-auto max-w-6xl space-y-6">
    <header><p className="text-sm font-medium text-amber-700">Área confidencial</p><h1 className="mt-1 text-3xl font-semibold text-[#142b4a]">Acompanhamento pastoral</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Regista visitas, telefonemas, aconselhamento e próximos contactos. O acesso é controlado por permissões próprias e pelo âmbito da congregação.</p></header>
    {params.created && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Acompanhamento registado com sucesso.</p>}
    {params.updated && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Registo pastoral actualizado.</p>}
    {params.error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Não foi possível guardar. Verifica os campos e as permissões.</p>}
    <section className="grid gap-4 sm:grid-cols-3"><article className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">Registos no histórico</p><p className="mt-2 text-2xl font-semibold">{recordsError ? "—" : rows.length}</p></article><article className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">Próximos acompanhamentos</p><p className="mt-2 text-2xl font-semibold">{recordsError ? "—" : upcoming}</p></article><article className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">Membros disponíveis</p><p className="mt-2 text-2xl font-semibold">{membersError ? "—" : (members ?? []).length}</p></article></section>
    {canManage && <section className="rounded-xl border bg-white p-5"><details><summary className="cursor-pointer list-none text-sm font-semibold text-[#142b4a]">＋ Registar acompanhamento pastoral</summary><form action={createPastoralRecord} className="mt-4 grid gap-4 border-t pt-4 sm:grid-cols-2">
      <label className="text-sm font-medium sm:col-span-2">Membro<select name="member_id" required className={field}><option value="">Seleccione o membro</option>{(members ?? []).map(m=><option key={m.id} value={m.id}>{m.full_name}{m.member_code ? " · "+m.member_code : ""}</option>)}</select></label>
      <label className="text-sm font-medium">Tipo<select name="record_type" className={field}><option value="visita">Visita</option><option value="telefonema">Telefonema</option><option value="aconselhamento">Aconselhamento</option><option value="oracao">Oração</option><option value="outro">Outro</option></select></label>
      <label className="text-sm font-medium">Data<input name="record_date" type="date" required defaultValue={today} className={field}/></label>
      <label className="text-sm font-medium sm:col-span-2">Assunto / motivo<input name="title" required minLength={2} maxLength={160} placeholder="Ex.: Visita de acompanhamento" className={field}/></label>
      <label className="text-sm font-medium sm:col-span-2">Descrição confidencial<textarea name="notes" maxLength={5000} rows={4} className={field} placeholder="Resumo do acompanhamento e orientações..."/></label>
      <label className="text-sm font-medium">Próxima data<input name="next_follow_up_at" type="date" className={field}/></label><p className="self-end text-xs text-slate-500">O responsável será associado à tua conta autenticada.</p>
      <div className="sm:col-span-2"><button className={button}>Guardar registo confidencial</button></div>
    </form></details></section>}
    <section className="space-y-3"><div><h2 className="text-xl font-semibold text-[#142b4a]">Histórico de acompanhamento</h2><p className="text-sm text-slate-500">Registos do mais recente para o mais antigo.</p></div>
      {recordsError ? <p className="rounded-xl bg-amber-50 p-5 text-sm text-amber-900">A estrutura ainda não está disponível na base de dados ou a tua conta não tem acesso. É necessário aplicar a migração de acompanhamento pastoral.</p>
      : rows.length ? <div className="space-y-3">{rows.map(row=>{const member=row.members as unknown as {full_name:string}; return <article key={row.id} className="rounded-xl border bg-white p-5"><p className="text-xs font-semibold uppercase text-amber-700">{types[row.record_type] ?? row.record_type}</p><h3 className="mt-1 font-semibold text-[#142b4a]">{row.title}</h3><p className="mt-1 text-sm text-slate-600">{member?.full_name ?? "Membro"}</p><p className="mt-1 text-xs text-slate-500">{new Date(row.record_date+"T12:00:00").toLocaleDateString("pt-AO")}{row.next_follow_up_at ? " · Próximo: "+new Date(row.next_follow_up_at+"T12:00:00").toLocaleDateString("pt-AO") : ""}</p>{row.notes && <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{row.notes}</p>}
      {canManage && <details className="mt-4 border-t pt-3"><summary className="cursor-pointer text-xs font-semibold">Editar registo</summary><form action={updatePastoralRecord} className="mt-3 grid gap-3 sm:grid-cols-2"><input type="hidden" name="record_id" value={row.id}/><label className="text-xs">Data<input name="record_date" type="date" required defaultValue={row.record_date} className={field}/></label><label className="text-xs">Próxima data<input name="next_follow_up_at" type="date" defaultValue={row.next_follow_up_at ?? ""} className={field}/></label><label className="text-xs sm:col-span-2">Assunto<input name="title" required minLength={2} maxLength={160} defaultValue={row.title} className={field}/></label><label className="text-xs sm:col-span-2">Descrição<textarea name="notes" rows={3} maxLength={5000} defaultValue={row.notes ?? ""} className={field}/></label><div><button className={button}>Guardar alterações</button></div></form></details>}</article>})}</div>
      : <div className="rounded-xl border border-dashed p-10 text-center text-sm text-slate-500">Ainda não existem registos pastorais. Use “Registar acompanhamento pastoral” para começar.</div>}
    </section>
    <p className="text-xs leading-5 text-slate-500">Os registos são confidenciais. O acesso é aplicado na base de dados através de políticas de segurança.</p>
  </main>;
}
