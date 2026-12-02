-- FFPMU Angola: foundation for the national, centralized information system.
-- Additive only: preserves existing members, branches, roles and operational data.
-- This migration is intentionally not applied to production as part of the code review.

begin;

-- The existing regions table becomes the canonical province catalog.
-- Codes are internal stable slugs, not ISO administrative codes.
create unique index if not exists regions_church_code_uidx
  on public.regions (church_id, code)
  where code is not null;

insert into public.regions (church_id, name, code)
select c.id, p.name, p.code
from public.churches c
cross join (values
  ('Bengo', 'bengo'),
  ('Benguela', 'benguela'),
  ('Bié', 'bie'),
  ('Cabinda', 'cabinda'),
  ('Cuando', 'cuando'),
  ('Cubango', 'cubango'),
  ('Cuanza Norte', 'cuanza-norte'),
  ('Cuanza Sul', 'cuanza-sul'),
  ('Cunene', 'cunene'),
  ('Huambo', 'huambo'),
  ('Huíla', 'huila'),
  ('Icolo e Bengo', 'icolo-e-bengo'),
  ('Luanda', 'luanda'),
  ('Lunda Norte', 'lunda-norte'),
  ('Lunda Sul', 'lunda-sul'),
  ('Malanje', 'malanje'),
  ('Moxico', 'moxico'),
  ('Moxico Leste', 'moxico-leste'),
  ('Namibe', 'namibe'),
  ('Uíge', 'uige'),
  ('Zaire', 'zaire')
) as p(name, code)
on conflict (church_id, name) do nothing;

-- Keep the existing operational status column intact. These new fields
-- explicitly separate life status from registration validation workflow.
alter table public.members
  add column if not exists life_status text,
  add column if not exists deceased_at date,
  add column if not exists registration_status text,
  add column if not exists registration_reviewed_at timestamptz,
  add column if not exists registration_reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists children_total integer,
  add column if not exists children_married integer,
  add column if not exists children_unmarried integer
    generated always as (
      case
        when children_total is null or children_married is null then null
        else children_total - children_married
      end
    ) stored;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.members'::regclass
      and conname = 'members_life_status_check'
  ) then
    alter table public.members
      add constraint members_life_status_check
      check (life_status is null or life_status in ('Activo', 'Falecido'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.members'::regclass
      and conname = 'members_deceased_date_check'
  ) then
    alter table public.members
      add constraint members_deceased_date_check
      check (
        (life_status is null and deceased_at is null)
        or (life_status = 'Activo' and deceased_at is null)
        or (life_status = 'Falecido' and deceased_at is not null)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.members'::regclass
      and conname = 'members_registration_status_check'
  ) then
    alter table public.members
      add constraint members_registration_status_check
      check (
        registration_status is null or registration_status in (
          'Novo cadastro',
          'Aguardando verificação local',
          'Em acompanhamento provincial',
          'Validado',
          'Necessita de correcção',
          'Rejeitado'
        )
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.members'::regclass
      and conname = 'members_children_counts_check'
  ) then
    alter table public.members
      add constraint members_children_counts_check
      check (
        (children_total is null or children_total >= 0)
        and (children_married is null or children_married >= 0)
        and (
          children_total is null
          or children_married is null
          or children_married <= children_total
        )
      );
  end if;
end
$$;

create index if not exists members_registration_status_idx
  on public.members (church_id, registration_status)
  where registration_status is not null;

create index if not exists members_life_status_idx
  on public.members (church_id, life_status)
  where life_status is not null;

commit;
