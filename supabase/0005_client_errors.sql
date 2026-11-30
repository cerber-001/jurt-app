-- Журнал ошибок приложения на устройствах (30.11.2026).
-- Клиент (src/lib/errlog.ts) шлёт обезличенную запись: сообщение, файл и строка, маршрут, язык, сборка, user agent, время.
-- Прямого доступа к таблице у anon/authenticated нет: писать можно только через RPC, читать — владельцу проекта (service_role / SQL).

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  payload jsonb not null
);
alter table public.client_errors enable row level security;   -- политик нет: через PostgREST таблица закрыта
revoke all on table public.client_errors from public, anon, authenticated;

-- Слишком длинные записи (мусор или попытка забить таблицу) молча отбрасываем.
create or replace function public.client_error_log(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if payload is null or jsonb_typeof(payload) <> 'object' or octet_length(payload::text) > 4000 then
    return;
  end if;
  insert into public.client_errors (payload) values (payload);
end $$;

revoke all on function public.client_error_log(jsonb) from public;
grant execute on function public.client_error_log(jsonb) to anon;
