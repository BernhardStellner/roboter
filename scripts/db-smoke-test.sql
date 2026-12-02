-- Rauchtest für Migration + Seed (lokal: psql -f db/migrations/001_init.sql -f db/seed.sql -f scripts/db-smoke-test.sql)
-- Prüft: Preis-Historie unveränderlich, keine Tabellen für Kunden-/Projektdaten vorhanden.
begin;
insert into products (id, organization_id, manufacturer_id, model_name)
  select '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000001', id, 'TESTDATEN Modell X' from manufacturers where name = 'Kress';
insert into product_prices (product_id, kind, amount_cents) values ('00000000-0000-0000-0000-0000000000aa', 'list', 100000);
do $$ begin
  begin update product_prices set amount_cents = 1; raise exception 'FAIL: Preisänderung erlaubt';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
do $$ begin
  if exists (select 1 from pg_tables where schemaname = 'public'
             and tablename in ('customers','projects','leads','quotes','appointments','attachments','notifications')) then
    raise exception 'FAIL: Tabelle für Kunden-/Projektdaten vorhanden';
  end if;
end $$;
rollback;
\echo 'DB-Rauchtest OK'
