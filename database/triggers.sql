alter table public.students
add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_student_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke execute on function public.set_student_updated_at()
from public, anon, authenticated;

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
before update on public.students
for each row execute function public.set_student_updated_at();

