import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Building2, MapPinned, Network, Users } from "lucide-react";

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: number | null;
  detail: string;
  icon: typeof Users;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{label}</p>
        <span className="flex size-10 items-center justify-center rounded-lg bg-slate-100 text-[#142b4a]">
          <Icon size={19} />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-[#142b4a]">
        {value === null ? "—" : value.toLocaleString("pt-AO")}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("church_id,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active) redirect("/login");
  if (!profile.church_id) redirect("/setup");

  const [
    membersResult,
    provincesResult,
    churchesResult,
    nationalDepartmentsResult,
    localDepartmentsResult,
  ] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }).eq("church_id", profile.church_id),
    supabase.from("regions").select("id", { count: "exact", head: true }).eq("church_id", profile.church_id),
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("church_id", profile.church_id),
    supabase.from("departments").select("id", { count: "exact", head: true }).eq("church_id", profile.church_id).is("branch_id", null),
    supabase.from("departments").select("id", { count: "exact", head: true }).eq("church_id", profile.church_id).not("branch_id", "is", null),
  ]);

  const metrics = [
    {
      label: "Membros registados",
      value: membersResult.error ? null : membersResult.count ?? 0,
      detail: "Registos existentes e visíveis no seu âmbito",
      icon: Users,
    },
    {
      label: "Províncias no catálogo",
      value: provincesResult.error ? null : provincesResult.count ?? 0,
      detail: "Objectivo nacional: 21 províncias",
      icon: MapPinned,
    },
    {
      label: "Igrejas locais",
      value: churchesResult.error ? null : churchesResult.count ?? 0,
      detail: "Igrejas associadas à instituição",
      icon: Building2,
    },
    {
      label: "Departamentos nacionais",
      value: nationalDepartmentsResult.error ? null : nationalDepartmentsResult.count ?? 0,
      detail: "Departamentos sem igreja local associada",
      icon: Network,
    },
    {
      label: "Departamentos locais",
      value: localDepartmentsResult.error ? null : localDepartmentsResult.count ?? 0,
      detail: "Departamentos associados às igrejas",
      icon: Network,
    },
  ];

  const hasQueryErrors = [
    membersResult,
    provincesResult,
    churchesResult,
    nationalDepartmentsResult,
    localDepartmentsResult,
  ].some((result) => !!result.error);

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-amber-700">Sistema nacional integrado</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142b4a]">Painel de controlo</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Indicadores consultados directamente na base de dados e limitados pelas permissões da sua conta.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
          FFPMU Angola · {new Date().toLocaleDateString("pt-AO", { timeZone: "Africa/Luanda" })}
        </span>
      </header>

      {hasQueryErrors && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Alguns indicadores não puderam ser consultados. Os valores indisponíveis são apresentados como traço, não como zero.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-[#142b4a]">Gestão da estrutura nacional</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          A plataforma está a ser reorganizada para administrar a Secretaria Nacional,
          as 21 províncias, as igrejas locais e os respectivos membros numa única base de dados.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/admin/organizacao" className="rounded-lg bg-[#142b4a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203d63]">
            Gerir províncias e igrejas
          </Link>
          <Link href="/admin/membros" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Consultar membros
          </Link>
          <Link href="/admin/relatorios" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Abrir relatórios
          </Link>
        </div>
      </section>

      <p className="text-xs leading-5 text-slate-500">
        Os indicadores representam apenas os registos existentes e acessíveis à conta autenticada.
        Os registos pendentes de validação serão separados dos totais oficiais na fase de validação.
      </p>
    </div>
  );
}
