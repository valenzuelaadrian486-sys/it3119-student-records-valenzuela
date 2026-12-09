-- Replace BOTH quoted UUID values with your two Auth user IDs.
do $$
declare
  allowed_ids text := $ids$
    'dc6230d5-b873-475f-8bde-03e2eed5df39'::uuid,
    '521c5e43-e18a-45da-96e4-26942db8c402'::uuid
  $ids$;
  t text;
begin
  foreach t in array array['department', 'courses', 'students'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('drop policy if exists class_operator_access on public.%I', t);
    execute format(
      'create policy class_operator_access on public.%I
       for all to authenticated
       using ((select auth.uid()) in (%s))
       with check ((select auth.uid()) in (%s))',
      t, allowed_ids, allowed_ids
    );
  end loop;
end;
$$;

