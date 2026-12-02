-- Rauchtest für Migration + Seed (lokal: psql -f supabase/migrations/*.sql -f supabase/seed.sql -f scripts/db-smoke-test.sql)
-- Prüft: Preis-Historie unveränderlich, Status-Historie automatisch, Mehrfacheinreichung blockiert.
begin;
insert into products (id, organization_id, manufacturer_id, model_name)
  select '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000001', id, 'TESTDATEN Modell X' from manufacturers where name = 'Kress';
insert into product_prices (product_id, kind, amount_cents) values ('00000000-0000-0000-0000-0000000000aa', 'list', 100000);
do $$ begin
  begin update product_prices set amount_cents = 1; raise exception 'FAIL: Preisänderung erlaubt';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
insert into projects (id, organization_id, public_ref) values ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-000000000001', 'RMP-TEST-1');
insert into leads (organization_id, project_id, consent_privacy_at, consent_text_version, idempotency_key)
  values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000bb', now(), 'v0-entwurf', 'k1');
update leads set status = 'quote';
do $$ begin
  if (select count(*) from project_status_history) <> 2 then raise exception 'FAIL: Statushistorie'; end if;
  begin
    insert into leads (organization_id, project_id, consent_privacy_at, consent_text_version, idempotency_key)
      values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000bb', now(), 'v0', 'k1');
    raise exception 'FAIL: Mehrfacheinreichung erlaubt';
  exception when unique_violation then null; end;
end $$;
rollback;
\echo 'DB-Rauchtest OK'
