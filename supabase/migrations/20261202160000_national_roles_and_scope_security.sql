-- Align role assignments with the national / provincial / local hierarchy.
-- In particular, roles.manage must never bypass the requested data scope.

begin;

create or replace function private.has_permission_for_scope(
  _church_id uuid,
  _permission_key text,
  _region_id uuid default null,
  _community_id uuid default null,
  _branch_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.role_assignments ra
    join public.role_permissions rp on rp.role_id = ra.role_id
    join public.permissions p on p.id = rp.permission_id
    join public.profiles pr on pr.id = ra.user_id
    left join public.branches b
      on b.id = _branch_id
     and b.church_id = _church_id
    where ra.user_id = (select auth.uid())
      and ra.church_id = _church_id
      and pr.is_active = true
      and p.permission_key = _permission_key
      and (
        -- National assignment.
        (
          ra.region_id is null
          and ra.community_id is null
          and ra.branch_id is null
        )
        -- Provincial assignment; a branch target resolves to its province.
        or (
          ra.region_id is not null
          and ra.region_id = coalesce(_region_id, b.region_id)
          and ra.community_id is null
          and ra.branch_id is null
        )
        -- Legacy community scope is retained only for backwards compatibility.
        or (
          ra.community_id is not null
          and ra.community_id = coalesce(_community_id, b.community_id)
          and ra.branch_id is null
        )
        -- Local assignment.
        or (
          ra.branch_id is not null
          and ra.branch_id = _branch_id
        )
      )
  );
$$;

revoke all on function private.has_permission_for_scope(uuid,text,uuid,uuid,uuid) from public;
grant execute on function private.has_permission_for_scope(uuid,text,uuid,uuid,uuid) to authenticated;

-- Province creation and editing is a national-only operation.
drop policy if exists "authorized users manage regions" on public.regions;
create policy "national users manage provinces"
on public.regions
for all to authenticated
using (
  private.has_permission_for_scope(church_id, 'provinces.manage', id, null, null)
)
with check (
  private.has_permission_for_scope(church_id, 'provinces.manage', id, null, null)
);

-- Local churches are managed through their province. The national assignment
-- matches every province; a future explicitly-authorized provincial role can
-- only affect branches belonging to its assigned province.
drop policy if exists "authorized users manage branches" on public.branches;
create policy "authorized users manage local churches"
on public.branches
for all to authenticated
using (
  private.has_permission_for_scope(
    church_id, 'churches.manage', region_id, community_id, id
  )
)
with check (
  private.has_permission_for_scope(
    church_id, 'churches.manage', region_id, community_id, id
  )
);

-- Remove legacy unscoped fallbacks from territorial read policies.
drop policy if exists "authorized users read regions" on public.regions;
create policy "authorized users read provinces in scope"
on public.regions
for select to authenticated
using (
  private.has_permission_for_scope(church_id, 'organization.read', id, null, null)
);

drop policy if exists "authorized users read branches" on public.branches;
create policy "authorized users read local churches in scope"
on public.branches
for select to authenticated
using (
  private.has_permission_for_scope(church_id, 'branches.read', region_id, community_id, id)
);

-- Role assignment writes are constrained to the caller's own administrative scope.
drop policy if exists "authorized users create role assignments" on public.role_assignments;
create policy "authorized users create role assignments"
on public.role_assignments
for insert to authenticated
with check (
  private.has_permission_for_scope(
    church_id, 'roles.manage', region_id, community_id, branch_id
  )
  and exists (
    select 1
    from public.roles r
    where r.id = role_id
      and r.church_id = role_assignments.church_id
  )
);

drop policy if exists "authorized users manage role assignments" on public.role_assignments;
create policy "authorized users manage role assignments"
on public.role_assignments
for update to authenticated
using (
  private.has_permission_for_scope(
    church_id, 'roles.manage', region_id, community_id, branch_id
  )
)
with check (
  private.has_permission_for_scope(
    church_id, 'roles.manage', region_id, community_id, branch_id
  )
  and exists (
    select 1
    from public.roles r
    where r.id = role_id
      and r.church_id = role_assignments.church_id
  )
);

drop policy if exists "authorized users delete role assignments" on public.role_assignments;
create policy "authorized users delete role assignments"
on public.role_assignments
for delete to authenticated
using (
  private.has_permission_for_scope(
    church_id, 'roles.manage', region_id, community_id, branch_id
  )
);

drop policy if exists "users read own role assignments or authorized assignments" on public.role_assignments;
create policy "users read own role assignments or authorized assignments"
on public.role_assignments
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_permission_for_scope(
    church_id, 'roles.read', region_id, community_id, branch_id
  )
);

-- Profile details are visible only within the caller's administrative scope.
drop policy if exists "users read own profile or authorized profiles" on public.profiles;
create policy "users read own profile or authorized profiles"
on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or private.has_permission_for_scope(
    church_id, 'profiles.read', null, null, branch_id
  )
);

-- Official permission catalog. These permissions are introduced before their
-- respective application screens/policies so later phases can bind to stable keys.
insert into public.permissions (permission_key, description)
values
  ('provinces.manage', 'Gerir o catálogo nacional de províncias'),
  ('churches.manage', 'Gerir igrejas locais'),
  ('members.registration.review.local', 'Verificar cadastros ao nível da igreja local'),
  ('members.registration.review.provincial', 'Acompanhar e validar cadastros ao nível provincial'),
  ('members.life_status.manage', 'Registar e corrigir a situação activo/falecido'),
  ('departments.read', 'Consultar departamentos nacionais e locais dentro do âmbito'),
  ('departments.create', 'Criar departamentos nacionais ou locais conforme o âmbito'),
  ('departments.update', 'Actualizar departamentos dentro do âmbito'),
  ('departments.archive', 'Desactivar departamentos dentro do âmbito'),
  ('categories.manage', 'Configurar categorias oficiais de membros'),
  ('chombo.manage', 'Configurar níveis e critérios Chombo'),
  ('statistics.read', 'Consultar estatísticas dentro do âmbito'),
  ('reports.export', 'Exportar relatórios dentro do âmbito'),
  ('audit.read', 'Consultar histórico de actividades e auditoria'),
  ('registration_links.manage', 'Criar e gerir links e QR Codes de cadastro')
on conflict (permission_key) do update
set description = excluded.description;

-- Official roles are created for each institutional tenant. No existing user
-- is reassigned automatically; assignments are a separate, deliberate action.
insert into public.roles (church_id, name, description, is_system)
select c.id, v.name, v.description, true
from public.churches c
cross join (values
  ('Administrador nacional', 'Configurações gerais e administração nacional'),
  ('Secretário nacional', 'Gestão nacional e acompanhamento de todas as províncias'),
  ('Secretário provincial', 'Gestão e acompanhamento dentro da província atribuída'),
  ('Secretário local', 'Gestão dentro da igreja local atribuída')
) as v(name, description)
on conflict (church_id, name) do update
set description = excluded.description,
    is_system = true;

-- National profiles have national permissions. The provincial and local roles
-- receive operational permissions; RLS further restricts each assignment scope.
with grants(role_name, permission_key) as (
  values
    ('Administrador nacional','branches.read'),
    ('Administrador nacional','church.read'),
    ('Administrador nacional','content.create'),
    ('Administrador nacional','content.delete'),
    ('Administrador nacional','content.read'),
    ('Administrador nacional','content.update'),
    ('Administrador nacional','members.create'),
    ('Administrador nacional','members.delete'),
    ('Administrador nacional','members.manage_sensitive'),
    ('Administrador nacional','members.read'),
    ('Administrador nacional','members.update'),
    ('Administrador nacional','organization.manage'),
    ('Administrador nacional','organization.read'),
    ('Administrador nacional','profiles.read'),
    ('Administrador nacional','roles.manage'),
    ('Administrador nacional','roles.read'),
    ('Administrador nacional','provinces.manage'),
    ('Administrador nacional','churches.manage'),
    ('Administrador nacional','members.registration.review.local'),
    ('Administrador nacional','members.registration.review.provincial'),
    ('Administrador nacional','members.life_status.manage'),
    ('Administrador nacional','departments.read'),
    ('Administrador nacional','departments.create'),
    ('Administrador nacional','departments.update'),
    ('Administrador nacional','departments.archive'),
    ('Administrador nacional','categories.manage'),
    ('Administrador nacional','chombo.manage'),
    ('Administrador nacional','statistics.read'),
    ('Administrador nacional','reports.export'),
    ('Administrador nacional','audit.read'),
    ('Administrador nacional','registration_links.manage'),
    ('Secretário nacional','branches.read'),
    ('Secretário nacional','church.read'),
    ('Secretário nacional','content.create'),
    ('Secretário nacional','content.delete'),
    ('Secretário nacional','content.read'),
    ('Secretário nacional','content.update'),
    ('Secretário nacional','members.create'),
    ('Secretário nacional','members.delete'),
    ('Secretário nacional','members.manage_sensitive'),
    ('Secretário nacional','members.read'),
    ('Secretário nacional','members.update'),
    ('Secretário nacional','organization.manage'),
    ('Secretário nacional','organization.read'),
    ('Secretário nacional','profiles.read'),
    ('Secretário nacional','roles.manage'),
    ('Secretário nacional','roles.read'),
    ('Secretário nacional','provinces.manage'),
    ('Secretário nacional','churches.manage'),
    ('Secretário nacional','members.registration.review.local'),
    ('Secretário nacional','members.registration.review.provincial'),
    ('Secretário nacional','members.life_status.manage'),
    ('Secretário nacional','departments.read'),
    ('Secretário nacional','departments.create'),
    ('Secretário nacional','departments.update'),
    ('Secretário nacional','departments.archive'),
    ('Secretário nacional','categories.manage'),
    ('Secretário nacional','chombo.manage'),
    ('Secretário nacional','statistics.read'),
    ('Secretário nacional','reports.export'),
    ('Secretário nacional','audit.read'),
    ('Secretário nacional','registration_links.manage'),
    ('Secretário provincial','branches.read'),
    ('Secretário provincial','organization.read'),
    ('Secretário provincial','members.create'),
    ('Secretário provincial','members.read'),
    ('Secretário provincial','members.update'),
    ('Secretário provincial','profiles.read'),
    ('Secretário provincial','roles.manage'),
    ('Secretário provincial','roles.read'),
    ('Secretário provincial','content.create'),
    ('Secretário provincial','content.read'),
    ('Secretário provincial','content.update'),
    ('Secretário provincial','members.registration.review.local'),
    ('Secretário provincial','members.registration.review.provincial'),
    ('Secretário provincial','departments.read'),
    ('Secretário provincial','statistics.read'),
    ('Secretário provincial','reports.export'),
    ('Secretário provincial','audit.read'),
    ('Secretário provincial','registration_links.manage'),
    ('Secretário local','branches.read'),
    ('Secretário local','members.create'),
    ('Secretário local','members.read'),
    ('Secretário local','members.update'),
    ('Secretário local','families.create'),
    ('Secretário local','families.read'),
    ('Secretário local','families.update'),
    ('Secretário local','members.registration.review.local'),
    ('Secretário local','departments.read'),
    ('Secretário local','departments.create'),
    ('Secretário local','departments.update'),
    ('Secretário local','departments.archive'),
    ('Secretário local','statistics.read'),
    ('Secretário local','reports.export')
)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join grants on grants.role_name = r.name
join public.permissions p on p.permission_key = grants.permission_key
where r.is_system = true
on conflict do nothing;

commit;
