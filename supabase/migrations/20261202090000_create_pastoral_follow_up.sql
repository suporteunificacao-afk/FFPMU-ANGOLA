-- Acompanhamento pastoral: histórico de visitas e próximos contactos, com permissões próprias.
insert into public.permissions (permission_key, description) values
  ('pastoral.read', 'Consultar registos de acompanhamento pastoral'),
  ('pastoral.manage', 'Criar e actualizar registos de acompanhamento pastoral')
on conflict (permission_key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.name in ('Administrador Nacional', 'Administrador principal')
  and p.permission_key in ('pastoral.read', 'pastoral.manage')
on conflict (role_id, permission_id) do nothing;

create table public.pastoral_records (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  branch_id uuid,
  member_id uuid not null,
  record_type text not null default 'visita' check (record_type in ('visita','telefonema','aconselhamento','oracao','outro')),
  record_date date not null default current_date,
  title text not null check (char_length(trim(title)) between 2 and 160),
  notes text,
  next_follow_up_at date,
  responsible_user_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pastoral_member_same_church foreign key (member_id, church_id)
    references public.members(id, church_id) on delete cascade,
  constraint pastoral_branch_same_church foreign key (branch_id, church_id)
    references public.branches(id, church_id) on delete set null (branch_id)
);

create index pastoral_records_member_date_idx
  on public.pastoral_records(member_id, record_date desc, created_at desc);
create index pastoral_records_follow_up_idx
  on public.pastoral_records(church_id, next_follow_up_at)
  where next_follow_up_at is not null;

alter table public.pastoral_records enable row level security;

create policy "pastoral records read authorized"
on public.pastoral_records for select to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id = pastoral_records.member_id
      and m.church_id = pastoral_records.church_id
      and private.has_permission_for_scope(
        m.church_id, 'pastoral.read', null, null, m.branch_id
      )
  )
);

create policy "pastoral records create authorized"
on public.pastoral_records for insert to authenticated
with check (
  exists (
    select 1 from public.members m
    where m.id = pastoral_records.member_id
      and m.church_id = pastoral_records.church_id
      and m.branch_id is not distinct from pastoral_records.branch_id
      and private.has_permission_for_scope(
        m.church_id, 'pastoral.manage', null, null, m.branch_id
      )
  )
);

create policy "pastoral records update authorized"
on public.pastoral_records for update to authenticated
using (
  exists (
    select 1 from public.members m
    where m.id = pastoral_records.member_id
      and m.church_id = pastoral_records.church_id
      and private.has_permission_for_scope(
        m.church_id, 'pastoral.manage', null, null, m.branch_id
      )
  )
)
with check (
  exists (
    select 1 from public.members m
    where m.id = pastoral_records.member_id
      and m.church_id = pastoral_records.church_id
      and m.branch_id is not distinct from pastoral_records.branch_id
      and private.has_permission_for_scope(
        m.church_id, 'pastoral.manage', null, null, m.branch_id
      )
  )
);

grant select, insert, update on public.pastoral_records to authenticated;
