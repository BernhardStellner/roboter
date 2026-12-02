-- Startdaten: Organisation, Einstellungen, Regeln. KEINE Produktdaten (kommen über den geprüften Import im Admin-Bereich).
insert into organizations (id, slug, name, brand_name, street, postcode, city, email, website, origin)
values ('00000000-0000-0000-0000-000000000001', 'roth', 'Eisen Roth Handels-GmbH', 'LET''S DOIT ROTH',
        'Heidenreichsteiner Straße 27', '3830', 'Waidhofen an der Thaya', 'office@roth-wt.com', 'https://www.roth-wt.com',
        st_setsrid(st_makepoint(15.2771268, 48.8178658), 4326))  -- Koordinate aus OpenStreetMap, im Admin prüfen
on conflict (id) do nothing;

insert into settings (organization_id, key, value, description) values
 ('00000000-0000-0000-0000-000000000001', 'vat', '{"ratePercent":20}', 'Umsatzsteuer Normalsatz AT'),
 ('00000000-0000-0000-0000-000000000001', 'service_area', '{"maxOneWayKm":null,"regions":["Waldviertel"]}', 'Einsatzgebiet'),
 ('00000000-0000-0000-0000-000000000001', 'inquiry', '{"recipient":"office@roth-wt.com","customerCopy":false}', 'Empfänger der Anfrage-Mails (Anfragen werden nicht gespeichert)'),
 ('00000000-0000-0000-0000-000000000001', 'savings_assumptions', '{"siteVisitMinutes":90,"avgSiteVisitKm":40}', 'Annahmen für eingesparte Arbeitszeit (Schätzung)')
on conflict do nothing;

insert into pricing_rules (organization_id, kind, name, config) values
 ('00000000-0000-0000-0000-000000000001', 'travel', 'Kilometersatz Standard',
  '{"ratePerKmCents":60,"minimumCents":0,"maxOneWayKm":null,"rounding":"cent","kmRounding":"none","freeTravel":false}');

insert into recommendation_rules (organization_id, kind, name, config) values
 ('00000000-0000-0000-0000-000000000001', 'weights', 'Initiale Gewichtung',
  '{"area":25,"terrain":20,"navigation":20,"zones":15,"time":10,"price":10}'),
 ('00000000-0000-0000-0000-000000000001', 'capacity_reserve', 'Kapazitätsreserve',
  '{"basePercent":10,"complexPlotPercent":10,"limitedWindowPercent":10,"perExtraZonePercent":5}');

insert into manufacturers (name, website) values
 ('Husqvarna', 'https://www.husqvarna.com/at/'),
 ('Segway Navimow', 'https://navimow.segway.com/'),
 ('Kress', 'https://www.kress.com/'),
 ('Gardena', 'https://www.gardena.com/at/')
on conflict (name) do nothing;
