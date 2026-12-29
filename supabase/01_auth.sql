-- 비밀번호 서버 확인: 비밀번호는 auth_secret 테이블에만 두고, 브라우저는 아래 함수로만 확인·변경
create table if not exists public.auth_secret (
  kind text not null check (kind in ('ta','admin','academy')),
  name text not null default '',
  pw text not null,
  is_admin boolean not null default false,
  self_changed boolean not null default false,
  fails int not null default 0,
  locked_until timestamptz,
  primary key (kind, name)
);
alter table public.auth_secret enable row level security;
revoke all on public.auth_secret from public, anon, authenticated;

-- 기존 비밀번호 이관 (이미 있으면 그대로 둠)
insert into public.auth_secret (kind, name, pw, is_admin)
select 'ta', e.key, e.value, coalesce(s.data->'adminAssistants' ? e.key, false)
from public.app_state s, jsonb_each_text(coalesce(s.data->'assistantPasswords', '{}'::jsonb)) e
where s.id = 'main' and e.value <> ''
on conflict do nothing;
insert into public.auth_secret (kind, name, pw)
select 'admin', '', data->>'adminPassword' from public.app_state where id = 'main' and coalesce(data->>'adminPassword','') <> ''
on conflict do nothing;
insert into public.auth_secret (kind, name, pw)
select 'academy', '', data->>'academyPassword' from public.app_state where id = 'main' and coalesce(data->>'academyPassword','') <> ''
on conflict do nothing;

create or replace function public._auth_retired(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select data->'inactiveAssistants' ? p_name from public.app_state where id = 'main'), false)
$$;
create or replace function public._auth_admin_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.auth_secret where kind = 'ta' and is_admin and not public._auth_retired(name)
$$;

-- 로그인 확인. 5번 틀리면 5분 잠금
create or replace function public.auth_login(p_kind text, p_name text, p_pw text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.auth_secret; f int;
begin
  select * into r from public.auth_secret where kind = p_kind and name = coalesce(p_name, '') for update;
  if not found or (r.kind = 'ta' and public._auth_retired(r.name)) then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if r.kind = 'admin' and public._auth_admin_count() > 0 then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'minutes', ceil(extract(epoch from r.locked_until - now()) / 60)::int);
  end if;
  if r.pw = p_pw then
    if r.fails > 0 or r.locked_until is not null then
      update public.auth_secret set fails = 0, locked_until = null where kind = r.kind and name = r.name;
    end if;
    return jsonb_build_object('ok', true, 'admin', r.is_admin or r.kind = 'admin');
  end if;
  f := case when r.locked_until is not null then 1 else r.fails + 1 end;
  update public.auth_secret set fails = f, locked_until = case when f >= 5 then now() + interval '5 minutes' end
    where kind = r.kind and name = r.name;
  if f >= 5 then return jsonb_build_object('ok', false, 'reason', 'locked', 'minutes', 5); end if;
  return jsonb_build_object('ok', false, 'reason', 'bad', 'left', 5 - f);
end $$;

-- 관리자 확인 (이름이 비어 있으면 관리자 비밀번호)
create or replace function public._auth_check_admin(p_name text, p_pw text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := public.auth_login(case when coalesce(p_name,'') = '' then 'admin' else 'ta' end, coalesce(p_name,''), p_pw);
  if (j->>'ok')::boolean and not (j->>'admin')::boolean then return jsonb_build_object('ok', false, 'reason', 'denied'); end if;
  return j;
end $$;

create or replace function public.auth_change_own(p_name text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := public.auth_login('ta', p_name, p_old);
  if not (j->>'ok')::boolean then return j; end if;
  if length(coalesce(p_new,'')) < 4 or length(p_new) > 64 then return jsonb_build_object('ok', false, 'reason', 'short'); end if;
  update public.auth_secret set pw = p_new, self_changed = true where kind = 'ta' and name = p_name;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.auth_list(p_name text, p_pw text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := public._auth_check_admin(p_name, p_pw);
  if not (j->>'ok')::boolean then return j; end if;
  return jsonb_build_object('ok', true, 'rows', coalesce(
    (select jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'pw', pw, 'self', self_changed)) from public.auth_secret), '[]'::jsonb));
end $$;

create or replace function public.auth_set_password(p_name text, p_pw text, p_kind text, p_target text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := public._auth_check_admin(p_name, p_pw);
  if not (j->>'ok')::boolean then return j; end if;
  if length(coalesce(p_new,'')) < 4 or length(p_new) > 64 then return jsonb_build_object('ok', false, 'reason', 'short'); end if;
  if p_kind not in ('ta','admin','academy') or (p_kind = 'ta') <> (coalesce(p_target,'') <> '') then return jsonb_build_object('ok', false, 'reason', 'denied'); end if;
  insert into public.auth_secret (kind, name, pw) values (p_kind, coalesce(p_target,''), p_new)
    on conflict (kind, name) do update set pw = excluded.pw, self_changed = false, fails = 0, locked_until = null;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.auth_set_admin(p_name text, p_pw text, p_target text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  j := public._auth_check_admin(p_name, p_pw);
  if not (j->>'ok')::boolean then return j; end if;
  if not p_on and public._auth_admin_count() <= 1 then return jsonb_build_object('ok', false, 'reason', 'last'); end if;
  update public.auth_secret set is_admin = p_on where kind = 'ta' and name = p_target;
  if not found then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._auth_retired(text), public._auth_admin_count(), public._auth_check_admin(text, text) from public, anon, authenticated;
grant execute on function public.auth_login(text, text, text), public.auth_change_own(text, text, text), public.auth_list(text, text),
  public.auth_set_password(text, text, text, text, text), public.auth_set_admin(text, text, text, boolean) to anon, authenticated;
