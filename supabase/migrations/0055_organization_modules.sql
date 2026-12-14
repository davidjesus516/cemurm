-- CEMURM 0055 — H7 · Módulos de organización activables por organización
--
-- Contrato de aceptación: features/module-activation.feature (PR #591) + odd/tasks/h7-module-activation-bdd.md
--
-- ── QUÉ RESUELVE ───────────────────────────────────────────────────────────────────────────
-- "El módulo académico es opcional por organización" deja de ser una frase y pasa a ser un
-- hecho verificable. Esta migración instala la capa de estado y los guards; NO implementa
-- todavía ninguna pantalla académica (aún no existen tablas de educación, sesiones,
-- materiales, observaciones ni inventario — se verifica con grep sobre
-- supabase/migrations/*.sql y src/data/repositories/).
--
-- Decisiones del contrato (S1–S7):
--   S1  Toda organización arranca con los 5 módulos enabled.
--   S2  Sólo org_owner alterna. org_admin / branch_admin / ajenos → 'not authorized'.
--   S3  El estado es por organización y por clave. No hay fuga entre organizaciones.
--   S4  La aplicación es gate de producto + guard de RPC. NO es RLS: el estado de módulo
--       reemplaza autorización? No. Oculta y bloquea superficie de producto; la
--       autorización sigue siendo la de siempre.
--   S5  Desactivar bloquea operaciones nuevas; nunca borra historia.
--   S6  El núcleo musical (canciones, setlists, repertorio) es independiente de los módulos.
--   S7  Una clave de módulo desconocida se rechaza con 'unknown module'.
--
-- ── POR QUÉ NO HAY RLS PARA EL "MÓDULO DESACTIVADO" ───────────────────────────────────────
-- RLS filtra filas, no verbs, y no puede expresar "esta organización no usa esta pantalla"
-- sin duplicar la matriz de permisos en cada política. El guard de RPC
-- (private.assert_module_enabled) es el punto único donde se consulta el estado, y el
-- gate de producto lo aplica en UI/rutas. La RLS de organization_modules sólo responde a
-- "¿qué organizaciones puede VER este usuario?", que sí es una pregunta de autorización.
--
-- ── CONVENCIONES DEL REPO (ver 0002_rls_core.sql, 0021_identity_account_lifecycle.sql,
--    0047_public_table_privileges.sql) ─────────────────────────────────────────────────────
--   · Helpers de tenencia en `private`, SECURITY DEFINER, `set search_path = ''`.
--   · RPCs públicas: wrapper delgado sobre el core privado, grants explícitos a
--     authenticated, `revoke execute ... from public, anon` siempre.
--   · `alter default privileges` sólo cubre el schema private: una función pública nueva
--     nace con el execute de PUBLIC y hay que revocarlo a mano.
--   · Supabase concede arwdDxtm a anon/authenticated/service_role al crear una tabla:
--     hay que revocar nombrando explícitamente a `authenticated` (0047 lo explica).

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 1. TABLA
-- ═══════════════════════════════════════════════════════════════════════════════════════

create table if not exists public.organization_modules (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  module_key  text not null check (module_key in ('education','sessions','materials','observations','inventory')),
  enabled     boolean not null default true,
  disabled_at timestamptz,
  disabled_by uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (org_id, module_key)
);

comment on table public.organization_modules is
  'Estado de activación de módulos por organización (H7). Sólo org_owner alterna; el resto de la autorización no cambia.';
comment on column public.organization_modules.disabled_at is
  'Cuándo se desactivó el módulo. Null cuando está enabled. Nunca se borra: es la historia del toggle.';
comment on column public.organization_modules.disabled_by is
  'Quién desactivó el módulo. Null cuando está enabled.';

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 2. SEMILLA — S1: toda organización arranca con los 5 módulos enabled
-- ═══════════════════════════════════════════════════════════════════════════════════════

-- Función de semilla reutilizada por el trigger de creación de organizaciones.
create or replace function private.seed_org_modules()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.organization_modules (org_id, module_key, enabled)
  values
    (new.id, 'education',     true),
    (new.id, 'sessions',      true),
    (new.id, 'materials',     true),
    (new.id, 'observations',  true),
    (new.id, 'inventory',     true)
  on conflict (org_id, module_key) do nothing;
  return new;
end $$;

revoke execute on function private.seed_org_modules() from public, anon, authenticated;

drop trigger if exists trg_seed_org_modules on public.organizations;
create trigger trg_seed_org_modules
  after insert on public.organizations
  for each row execute function private.seed_org_modules();

-- Organizaciones que ya existían antes de esta migración.
insert into public.organization_modules (org_id, module_key, enabled)
select o.id, m.module_key, true
from public.organizations o
cross join (values ('education'), ('sessions'), ('materials'), ('observations'), ('inventory')) as m(module_key)
on conflict (org_id, module_key) do nothing;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 3. RLS — S3: cada usuario ve el estado sólo de sus organizaciones
-- ═══════════════════════════════════════════════════════════════════════════════════════

alter table public.organization_modules enable row level security;

-- Lectura: cualquier miembro activo de la organización necesita conocer el estado para que
-- el gate de producto hiding/ocultar las pantallas correctas (S4).
create policy organization_modules_select_member
  on public.organization_modules for select
  using (private.is_org_member((select auth.uid()), organization_modules.org_id) is not null);

-- No hay políticas de insert/update/delete a propósito: TODA escritura pasa por
-- public.toggle_org_module (SECURITY DEFINER), que valida el rol. Sin esas políticas, un
-- UPDATE directo tampoco encontraría filas escribibles aunque el rol tuviese el verbo.

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 4. ACL — la tabla nace con arwdDxtm para anon/authenticated/service_role
-- ═══════════════════════════════════════════════════════════════════════════════════════

revoke all on table public.organization_modules from public, anon, authenticated;
grant select on table public.organization_modules to authenticated;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 5. GUARD — el punto único donde se consulta el estado (S4, S7)
-- ═══════════════════════════════════════════════════════════════════════════════════════

-- El guard que las RPCs de cada módulo van a llamar. Vive en `private` a propósito: los
-- clientes no lo invocan (un gate de producto no es un permiso), las RPCs server-side sí,
-- porque SECURITY DEFINER corre como el dueño y conserva el execute.
--
--   · clave desconocida → 'unknown module'  (S7)
--   · módulo desactivado → 'module disabled' (S4)
--
create or replace function private.assert_module_enabled(p_org_id uuid, p_module_key text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_enabled boolean;
begin
  if p_module_key not in ('education','sessions','materials','observations','inventory') then
    raise exception 'unknown module';
  end if;

  -- Ausencia de fila significa "enabled": una organización creada fuera del trigger, o una
  -- fila borrada a mano, nunca debe dejar un módulo bloqueado por silencio.
  select coalesce(om.enabled, true) into v_enabled
  from (select 1) seed
  left join public.organization_modules om
    on om.org_id = p_org_id and om.module_key = p_module_key;

  if not v_enabled then
    raise exception 'module disabled';
  end if;
end $$;

revoke execute on function private.assert_module_enabled(uuid, text) from public, anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 6. RPCs — estado y alternancia
-- ═══════════════════════════════════════════════════════════════════════════════════════

-- 6.1 get_org_modules: el estado que consume el gate de producto.
create or replace function public.get_org_modules(p_org_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_caller is null then
    raise exception 'not authorized';
  end if;

  -- S3: un usuario que no es miembro no lee el estado de esa organización.
  if private.is_org_member(v_caller, p_org_id) is null then
    raise exception 'not authorized';
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'module_key', m.module_key,
             'enabled',    m.enabled,
             'disabled_at', m.disabled_at
           ) order by m.module_key
         ), '[]'::jsonb)
  into v_result
  from (
    select k.module_key,
           coalesce(om.enabled, true) as enabled,
           om.disabled_at
    from unnest(array['education','sessions','materials','observations','inventory']) as k(module_key)
    left join public.organization_modules om
      on om.org_id = p_org_id and om.module_key = k.module_key
  ) m;

  return v_result;
end $$;

-- 6.2 toggle_org_module: S2 (sólo org_owner), S5 (no borra historia), S7 (clave desconocida).
create or replace function public.toggle_org_module(
  p_org_id      uuid,
  p_module_key  text,
  p_enable      boolean
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := (select auth.uid());
  v_row    public.organization_modules%rowtype;
begin
  if v_caller is null then
    raise exception 'not authorized';
  end if;

  -- S2: org_owner y sólo org_owner. org_admin, branch_admin, instructor y los ajenos caen acá.
  if not private.session_role_in(v_caller, p_org_id, array['org_owner']) then
    raise exception 'not authorized';
  end if;

  -- S7: la clave se valida antes de tocar nada.
  if p_module_key not in ('education','sessions','materials','observations','inventory') then
    raise exception 'unknown module';
  end if;

  if not exists(select 1 from public.organizations where id = p_org_id) then
    raise exception 'org not found';
  end if;

  -- S5: alternar sólo cambia el estado. La fila, y con ella la historia del toggle, no se
  -- borra nunca; desactivar bloquea operaciones nuevas, no la lectura del pasado.
  insert into public.organization_modules (org_id, module_key, enabled, disabled_at, disabled_by, updated_at)
  values (
    p_org_id,
    p_module_key,
    p_enable,
    case when p_enable then null else now() end,
    case when p_enable then null else v_caller end,
    now()
  )
  on conflict (org_id, module_key) do update
    set enabled     = excluded.enabled,
        disabled_at = excluded.disabled_at,
        disabled_by = excluded.disabled_by,
        updated_at  = excluded.updated_at;

  select * into v_row
  from public.organization_modules
  where org_id = p_org_id and module_key = p_module_key;

  return jsonb_build_object(
    'org_id',      v_row.org_id,
    'module_key',  v_row.module_key,
    'enabled',     v_row.enabled,
    'disabled_at', v_row.disabled_at,
    'disabled_by', v_row.disabled_by
  );
end $$;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 7. GRANTS DE FUNCIONES
-- ═══════════════════════════════════════════════════════════════════════════════════════

revoke execute on function public.get_org_modules(uuid) from public, anon;
grant execute on function public.get_org_modules(uuid) to authenticated;

revoke execute on function public.toggle_org_module(uuid, text, boolean) from public, anon;
grant execute on function public.toggle_org_module(uuid, text, boolean) to authenticated;
