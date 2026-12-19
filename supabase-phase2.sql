-- المرحلة 2: ترقيم الخادم للمزامنة (شغّله مرة واحدة في Supabase ← SQL Editor ← Run)
-- آمن للتكرار. لا يحذف شيئاً ولا يغيّر بيانات أحد.
alter table public.os_data add column if not exists rev bigint not null default 1;
alter table public.os_data add column if not exists avatar text;
alter table public.os_data add column if not exists avatar_h text;

create or replace function public.os_data_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.rev := old.rev + 1; else new.rev := 1; end if;
  return new;
end $$;

drop trigger if exists os_data_touch on public.os_data;
create trigger os_data_touch before insert or update on public.os_data
for each row execute function public.os_data_touch();
