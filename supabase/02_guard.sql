-- 새 버전 배포 뒤 실행: 일정 데이터에서 비밀번호를 지우고, 예전 화면이 열려 있는 기기가 저장해도 다시 들어가지 않게 막음
create or replace function public.app_state_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id <> 'main' or jsonb_typeof(new.data) <> 'object' then return new; end if;
  new.data := new.data - 'assistantPasswords' - 'adminPassword' - 'academyPassword';
  if tg_op = 'UPDATE' then
    if not new.data ? 'settleSubs' and old.data ? 'settleSubs' then new.data := new.data || jsonb_build_object('settleSubs', old.data->'settleSubs'); end if;
    if not new.data ? 'authRev' and old.data ? 'authRev' then new.data := new.data || jsonb_build_object('authRev', old.data->'authRev'); end if;
  end if;
  -- 관리자 목록은 auth_secret이 기준
  new.data := new.data || jsonb_build_object('adminAssistants',
    coalesce((select jsonb_agg(name order by name) from public.auth_secret where kind = 'ta' and is_admin), '[]'::jsonb));
  return new;
end $$;
revoke all on function public.app_state_guard() from public, anon, authenticated;
drop trigger if exists app_state_guard on public.app_state;
create trigger app_state_guard before insert or update on public.app_state for each row execute function public.app_state_guard();
update public.app_state set data = data where id = 'main';
