import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  assignLocalChurchProvince,
  createLocalChurch,
  initializeNationalProvinces,
  setLocalChurchActive,
} from "./actions";
import { ANGOLA_PROVINCES } from "@/lib/provinces";

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800";
const button = "rounded-lg bg-[#142b4a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203d63]";

type SearchParams = {
  created?: string;
  initialized?: string;
  updated?: string;
  error?: string;
};

export default async function OrganizationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("church_id,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active) redirect("/login");
  if (!profile.church_id) redirect("/setup");

  const [
    { data: regions, error: regionError },
    { data: branches, error: branchError },
  ] = await Promise.all([
    supabase
      .from("regions")
      .select("id,name,code,is_active")
      .eq("church_id", profile.church_id)
      .order("name"),
    supabase
      .from("branches")
      .select("id,name,address,region_id,is_active")
      .eq("church_id", profile.church_id)
      .order("name"),
  ]);

  const provinceRows = regions ?? [];
  const churchRows = branches ?? [];
  const knownProvinceIds = new Set(provinceRows.map((province) => province.id));
  const unassignedChurches = churchRows.filter(
    (church) => !church.region_id || !knownProvinceIds.has(church.region_id),
  );
  const missingProvinceCount = Math.max(0, ANGOLA_PROVINCES.length - provinceRows.length);

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header>
        <Link href="/admin" className="text-sm text-blue-700 hover:underline">
          ← Painel
        </Link>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-amber-700">
          Administração nacional
        </p>
        <h1 className="mt-1 text-3xl font-semibold text-[#142b4a]">
          Províncias e igrejas locais
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          A estrutura territorial oficial tem 21 províncias. Cada igreja local deve
          estar associada a uma única província. Não existem departamentos provinciais.
        </p>
      </header>

      {params.initialized && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Catálogo das províncias verificado. Nenhum registo existente foi substituído.
        </p>
      )}
      {params.created === "church" && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Igreja local registada com sucesso.
        </p>
      )}
      {params.updated && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Associação territorial actualizada.
        </p>
      )}
      {(params.error || regionError || branchError) && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Não foi possível concluir a operação. Confirme as permissões e os dados seleccionados.
        </p>
      )}

      {missingProvinceCount > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div>
            <h2 className="font-semibold text-amber-950">Catálogo nacional incompleto</h2>
            <p className="mt-1 text-sm text-amber-900">
              Existem {provinceRows.length} de {ANGOLA_PROVINCES.length} províncias registadas.
              A preparação adiciona apenas as províncias em falta.
            </p>
          </div>
          <form action={initializeNationalProvinces}>
            <button className={button}>Preparar as 21 províncias</button>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-[#142b4a]">Registar igreja local</h2>
        <p className="mt-1 text-sm text-slate-500">
          A igreja fica associada à província seleccionada desde a criação.
        </p>
        {provinceRows.length === 0 ? (
          <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            Primeiro prepare o catálogo das 21 províncias.
          </p>
        ) : (
          <form action={createLocalChurch} className="mt-4 grid gap-3 md:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">
              Província
              <select name="province_id" required defaultValue="" className={field + " mt-1"}>
                <option value="" disabled>Seleccione a província</option>
                {provinceRows.filter((province) => province.is_active).map((province) => (
                  <option key={province.id} value={province.id}>{province.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Nome da igreja local
              <input name="name" required minLength={2} maxLength={120} className={field + " mt-1"} />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Endereço (opcional)
              <input name="address" maxLength={240} className={field + " mt-1"} />
            </label>
            <div className="md:col-span-3">
              <button className={button}>Registar igreja local</button>
            </div>
          </form>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#142b4a]">Mapa administrativo por província</h2>
            <p className="text-sm text-slate-500">
              {provinceRows.length} províncias · {churchRows.length} igrejas locais registadas
            </p>
          </div>
        </div>
        {provinceRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            O catálogo provincial ainda não foi preparado.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {provinceRows.map((province) => {
              const localChurches = churchRows.filter((church) => church.region_id === province.id);
              return (
                <article key={province.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[#142b4a]">{province.name}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {localChurches.length} igreja(s) local(is)
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] text-slate-600">
                      {province.code || "Sem código"}
                    </span>
                  </div>
                  {localChurches.length > 0 ? (
                    <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      {localChurches.map((church) => (
                        <li key={church.id} className="flex items-start justify-between gap-2 text-sm">
                          <div>
                            <p className="font-medium text-slate-800">{church.name}</p>
                            {church.address && <p className="text-xs text-slate-500">{church.address}</p>}
                          </div>
                          <form action={setLocalChurchActive} className="shrink-0">
                            <input type="hidden" name="branch_id" value={church.id} />
                            <input type="hidden" name="is_active" value={String(!church.is_active)} />
                            <button className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600">
                              {church.is_active ? "Desactivar" : "Activar"}
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-400">
                      Sem igrejas registadas.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {unassignedChurches.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-white p-5">
          <h2 className="font-semibold text-[#142b4a]">Igrejas sem província atribuída</h2>
          <p className="mt-1 text-sm text-slate-500">
            Estes registos foram preservados. Seleccione a província correcta; nenhuma associação foi inferida.
          </p>
          <div className="mt-4 space-y-3">
            {unassignedChurches.map((church) => (
              <form key={church.id} action={assignLocalChurchProvince} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="branch_id" value={church.id} />
                <div>
                  <p className="font-medium text-slate-800">{church.name}</p>
                  {church.address && <p className="text-xs text-slate-500">{church.address}</p>}
                </div>
                <label className="text-xs font-medium text-slate-600">
                  Província correcta
                  <select name="province_id" required defaultValue="" className={field + " mt-1"}>
                    <option value="" disabled>Seleccione</option>
                    {provinceRows.map((province) => (
                      <option key={province.id} value={province.id}>{province.name}</option>
                    ))}
                  </select>
                </label>
                <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">
                  Associar
                </button>
              </form>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
