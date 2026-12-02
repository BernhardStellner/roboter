-- ROTH Mähroboter-Gartenplaner – Initiales Schema
-- Ziel: PostgreSQL 15+ mit PostGIS 3 (Supabase, EU-Region).
-- Konventionen:
--   * Geldbeträge als bigint in Cent (brutto, sofern nicht *_net_cents).
--   * Geometrien in EPSG:4326 (geography-taugliche Speicherung, Austausch als GeoJSON),
--     Flächen werden in der Anwendung in lokal-metrischer Projektion berechnet und als Zahl mitgespeichert.
--   * Mandantenfähigkeit vorbereitet über organization_id (White-Label), im MVP genau eine Organisation.
--   * Unbekannte technische Werte = NULL + Status "unknown" in product_specifications (nie erfundene Defaults).
--   * Kein Zugriff für anon/authenticated über PostgREST: RLS aktiv, Zugriff nur serverseitig (service role)
--     bzw. über explizite Policies für Mitarbeiter (siehe unten).

create extension if not exists postgis;
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type user_role as enum ('admin', 'sales', 'technician', 'management', 'readonly');
create type approval_status as enum ('draft', 'pending_review', 'approved', 'rejected', 'archived');
create type sales_mode as enum ('normal', 'preferred', 'clearance', 'do_not_recommend', 'unavailable');
create type navigation_tech as enum ('boundary_wire', 'random', 'systematic', 'rtk_gnss', 'network_rtk', 'camera', 'lidar', 'hybrid');
create type spec_status as enum ('verified', 'unverified', 'unknown', 'not_applicable');
create type risk_class as enum ('green', 'yellow', 'red');
create type lead_status as enum (
  'new', 'in_progress', 'clarification_needed', 'site_visit_needed', 'quote', 'accepted',
  'installation_scheduled', 'done', 'rejected', 'archived'
);
create type project_origin as enum ('customer_web', 'staff_phone', 'staff_internal');
create type obstacle_kind as enum (
  'haus', 'garage', 'gartenhaus', 'terrasse', 'pool', 'teich', 'blumenbeet', 'gemuesebeet', 'baum', 'hecke',
  'spielgeraet', 'nicht_maehen', 'sonstiges'
);
create type point_kind as enum ('ladestation', 'rtk_antenne', 'stromanschluss');
create type geometry_source as enum ('user', 'suggestion_cadastre', 'suggestion_osm', 'suggestion_cv', 'staff');
create type notification_status as enum ('pending', 'sent', 'failed');

-- ---------------------------------------------------------------------------
-- Organisation & Benutzer
-- ---------------------------------------------------------------------------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand_name text,
  street text, postcode text, city text, country text default 'AT',
  email text, phone text, website text,
  vat_id text,
  origin geometry(Point, 4326),               -- Ausgangspunkt für Anfahrt
  branding jsonb not null default '{}'::jsonb, -- Farben, Logo-Asset-ID (White-Label)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  auth_user_id uuid unique,                    -- Supabase auth.users.id
  email text not null,
  display_name text not null,
  role user_role not null default 'sales',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, email)
);

-- ---------------------------------------------------------------------------
-- Einstellungen & Regeln (Geschäftsregeln nicht im Code)
-- ---------------------------------------------------------------------------
create table settings (
  organization_id uuid not null references organizations(id),
  key text not null,                           -- z. B. 'travel', 'vat', 'service_area', 'geodata_providers', 'retention'
  value jsonb not null,
  description text,
  updated_by uuid references users(id),
  updated_at timestamptz not null default now(),
  primary key (organization_id, key)
);

create table pricing_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  kind text not null check (kind in ('travel', 'travel_zone', 'rounding', 'promotion')),
  name text not null,
  config jsonb not null,                       -- z. B. {"ratePerKmCents":60,"minimumCents":0,...}
  valid_from timestamptz, valid_to timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table recommendation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  kind text not null check (kind in ('weights', 'capacity_reserve', 'risk', 'exclusion')),
  name text not null,
  config jsonb not null,                       -- z. B. {"area":25,"terrain":20,"navigation":20,"zones":15,"time":10,"price":10}
  version int not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Produkte
-- ---------------------------------------------------------------------------
create table manufacturers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  website text,
  logo_asset_path text,                        -- nur mit dokumentierter Nutzungsfreigabe
  logo_license_note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  manufacturer_id uuid not null references manufacturers(id),
  model_name text not null,
  article_number text,
  ean text,
  model_year int,
  description text,                            -- eigene Texte, keine kopierten Herstellertexte
  product_url text,
  image_asset_path text,
  image_license_note text,                     -- Quelle/Freigabe des Produktbildes
  navigation navigation_tech[] not null default '{}',
  installation_effort text,
  installation_scope text,                     -- Beschreibung der inkludierten Leistungen
  active boolean not null default true,
  stock_qty int,
  sales_mode sales_mode not null default 'normal',
  sales_priority int not null default 0,
  clearance_until date,
  approval approval_status not null default 'draft',
  approved_by uuid references users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, manufacturer_id, model_name)
);

-- Technische Eigenschaften als Schlüssel/Wert mit Status und Quelle → "unbekannt" ist darstellbar
create table product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  key text not null,          -- z. B. max_area_m2, max_slope_percent, max_edge_slope_percent, min_passage_cm, zones_max,
                              --      separate_zones, cut_width_cm, speed_m_min, area_per_hour_m2, battery_min, charge_min,
                              --      mowing_patterns, obstacle_detection, needs_rtk_station, needs_mobile_data, needs_wifi
  value_num numeric,
  value_text text,
  value_bool boolean,
  unit text,
  status spec_status not null default 'unknown',
  source_id uuid,             -- → product_sources
  manually_maintained boolean not null default false, -- ROTH-Pflege, Import darf nicht überschreiben
  updated_at timestamptz not null default now(),
  unique (product_id, key)
);

create table product_sources (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  kind text not null check (kind in ('manufacturer_website', 'datasheet', 'distributor_feed', 'manual', 'import_file')),
  url text,
  retrieved_at timestamptz not null,
  market text not null default 'AT',
  quality text check (quality in ('high', 'medium', 'low')),
  notes text
);
alter table product_specifications add constraint product_specifications_source_fk foreign key (source_id) references product_sources(id);

create table product_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  provider text not null,                      -- ProductImportProvider-ID
  file_name text,
  status text not null check (status in ('uploaded', 'validated', 'pending_review', 'applied', 'rejected', 'failed')),
  stats jsonb not null default '{}'::jsonb,
  diff jsonb,                                  -- vorgeschlagene Änderungen je Produkt/Feld zur manuellen Freigabe
  created_by uuid references users(id),
  reviewed_by uuid references users(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Preise historisiert: niemals überschreiben, neue Zeile mit Gültigkeit anlegen
create table product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  kind text not null check (kind in ('list', 'promo')),
  amount_cents bigint not null check (amount_cents >= 0),
  vat_rate numeric(5,2) not null default 20.00,
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  source_id uuid references product_sources(id),
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index on product_prices (product_id, kind, valid_from desc);

create table installation_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  amount_cents bigint not null check (amount_cents >= 0),
  scope_description text not null,             -- inkludierte Leistungen
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table accessories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  manufacturer_id uuid references manufacturers(id),
  name text not null,
  article_number text,
  ean text,
  price_cents bigint check (price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table product_accessories (
  product_id uuid not null references products(id) on delete cascade,
  accessory_id uuid not null references accessories(id) on delete cascade,
  requirement text not null check (requirement in ('required', 'optional', 'conditional')),
  condition jsonb,                             -- z. B. {"when":"no_mobile_coverage"}
  primary key (product_id, accessory_id)
);

-- ---------------------------------------------------------------------------
-- Kunden, Projekte, Geometrien
-- ---------------------------------------------------------------------------
create table customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text,
  created_at timestamptz not null default now(),
  delete_after date                            -- Aufbewahrungsfrist (administrierbar)
);
create index on customers (organization_id, email);

create table projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  public_ref text not null unique,             -- lesbare Projekt-ID, z. B. RMP-2026-000123
  origin project_origin not null default 'customer_web',
  customer_id uuid references customers(id),
  address_label text,
  location geometry(Point, 4326),
  manufacturer_preference text[] not null default '{}',
  no_preference boolean not null default false,
  answers jsonb not null default '{}'::jsonb,  -- Antworten auf Zusatzfragen (Bäume, Stromanschluss, Zeitfenster …)
  current_version_id uuid,
  resume_token_hash text,                      -- optionaler sicherer Speicherlink (nur Hash speichern)
  resume_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on projects using gist (location);

-- Versionshistorie: Kundenplanung (v1) bleibt unverändert, Mitarbeiteränderungen erzeugen neue Versionen
create table project_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  version int not null,
  author_kind text not null check (author_kind in ('customer', 'staff', 'system')),
  author_user_id uuid references users(id),
  plan jsonb not null,                         -- vollständiger GardenPlan als GeoJSON-artige Struktur (Snapshot)
  area_result jsonb,                           -- Ergebnis computeAreas() zum Zeitpunkt der Version
  note text,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);
alter table projects add constraint projects_current_version_fk foreign key (current_version_id) references project_versions(id);

create table project_geometries (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  kind text not null check (kind in ('parcel', 'point')),
  point_kind point_kind,
  label text,
  external_ref text,                           -- z. B. KG/GNR aus DKM
  geom geometry(Geometry, 4326) not null,
  source geometry_source not null default 'user'
);
create index on project_geometries using gist (geom);

create table mowing_zones (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  name text not null,
  color text,
  geom geometry(Polygon, 4326) not null,
  net_area_m2 numeric(12,2),
  perimeter_m numeric(12,2),
  sort int not null default 0
);
create index on mowing_zones using gist (geom);

create table obstacles (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  kind obstacle_kind not null,
  label text,
  geom geometry(Polygon, 4326) not null,
  source geometry_source not null default 'user',
  confirmed boolean not null default true
);
create index on obstacles using gist (geom);

create table connection_corridors (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  from_zone_id uuid references mowing_zones(id) on delete set null,
  to_zone_id uuid references mowing_zones(id) on delete set null,
  geom geometry(LineString, 4326) not null,
  width_m numeric(6,2),
  length_m numeric(10,2)
);

create table elevation_analyses (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  zone_id uuid references mowing_zones(id) on delete cascade,
  provider text not null,
  data_date date,
  cell_size_m numeric(6,2),
  quality text not null check (quality in ('hoch', 'eingeschraenkt', 'unzureichend')),
  stats jsonb not null,                        -- Mittel, P95, Max plausibel, Höhendifferenz, Klassenanteile, Rand, Korridore
  manual_input jsonb,                          -- Kundenangaben zu steilen Bereichen
  created_at timestamptz not null default now()
);

create table simulations (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  product_id uuid not null references products(id),
  mode text not null check (mode in ('random', 'parallel', 'systematic', 'zones')),
  params jsonb not null,
  result jsonb not null,                       -- Zeitbandbreiten, Ladezyklen, unerreichbare Zonen
  engine_version text not null,
  created_at timestamptz not null default now()
);

create table recommendations (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references project_versions(id) on delete cascade,
  engine_version text not null,
  rules_snapshot jsonb not null,               -- Gewichte/Regeln zum Zeitpunkt der Berechnung
  input_snapshot jsonb not null,
  results jsonb not null,                      -- je Produkt: Ausschlussgründe, Teilscores, Gesamtscore, Rang
  roth_pick uuid references products(id),
  cheapest_pick uuid references products(id),
  premium_pick uuid references products(id),
  risk risk_class,
  risk_reasons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Vertrieb
-- ---------------------------------------------------------------------------
create table leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  project_id uuid not null unique references projects(id) on delete cascade,
  status lead_status not null default 'new',
  assigned_user_id uuid references users(id),
  chosen_product_id uuid references products(id),
  alternative_product_id uuid references products(id),
  estimate_snapshot jsonb,                     -- Kostenschätzung wie dem Kunden angezeigt (unveränderlich)
  estimated_value_cents bigint,
  risk risk_class,
  preferred_time_of_day text,
  customer_note text,
  consent_privacy_at timestamptz not null,
  consent_text_version text not null,
  idempotency_key text not null unique,        -- Schutz gegen Mehrfacheinreichung
  submitted_ip_hash text,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on leads (organization_id, status);

create table project_status_history (
  id bigserial primary key,
  lead_id uuid not null references leads(id) on delete cascade,
  from_status lead_status,
  to_status lead_status not null,
  changed_by uuid references users(id),
  note text,
  changed_at timestamptz not null default now()
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  kind text not null check (kind in ('wish_1', 'wish_2', 'site_visit', 'installation')),
  date date not null,
  time_of_day text,
  confirmed boolean not null default false,    -- Wunschtermine sind nie verbindlich
  confirmed_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table internal_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  author_id uuid not null references users(id),
  body text not null,
  created_at timestamptz not null default now()
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  storage_path text not null,                  -- privater Bucket, Zugriff nur über signierte, befristete URLs
  mime_type text not null,
  size_bytes int not null,
  sha256 text not null,
  exif_stripped boolean not null default false,
  uploaded_by_kind text not null check (uploaded_by_kind in ('customer', 'staff')),
  created_at timestamptz not null default now()
);

create sequence quote_number_seq;

create table quotes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  quote_number text not null unique,
  version int not null default 1,
  project_version_id uuid references project_versions(id),
  quote_date date not null default current_date,
  valid_until date not null,
  customer_snapshot jsonb not null,            -- Kundendaten zum Angebotszeitpunkt
  scope_text text,
  reservations_text text,                      -- technische Vorbehalte
  discount_cents bigint not null default 0,
  net_cents bigint not null,
  vat_cents bigint not null,
  gross_cents bigint not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'declined', 'expired', 'superseded')),
  pdf_storage_path text,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  unique (lead_id, version)
);

create table quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references quotes(id) on delete cascade,
  position int not null,
  kind text not null check (kind in ('product', 'installation', 'accessory', 'travel', 'service', 'discount')),
  product_id uuid references products(id),
  accessory_id uuid references accessories(id),
  description text not null,                   -- Text eingefroren
  qty numeric(10,2) not null default 1,
  unit_gross_cents bigint not null,            -- Preis eingefroren (unabhängig von späteren Preisänderungen)
  vat_rate numeric(5,2) not null default 20.00,
  line_gross_cents bigint not null
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete cascade,
  channel text not null default 'email',
  template text not null,
  recipient text not null,
  status notification_status not null default 'pending',
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (status, next_attempt_at);

create table audit_logs (
  id bigserial primary key,
  organization_id uuid references organizations(id),
  actor_user_id uuid references users(id),
  actor_kind text not null check (actor_kind in ('staff', 'customer', 'system')),
  action text not null,                        -- z. B. 'product.price.update', 'lead.status.change', 'user.role.change'
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index on audit_logs (organization_id, created_at desc);

-- Amtliche Adresspunkte (BEV-Adressregister, Open Data) für eigene Adresssuche ohne Drittanbieter
create table address_points (
  id bigint primary key,
  street text, house_number text, postcode text, municipality text, locality text,
  search text generated always as (lower(coalesce(street,'') || ' ' || coalesce(house_number,'') || ' ' || coalesce(postcode,'') || ' ' || coalesce(municipality,'') || ' ' || coalesce(locality,''))) stored,
  geom geometry(Point, 4326) not null,
  data_date date not null
);
create index on address_points using gin (search gin_trgm_ops);
create index on address_points using gist (geom);

-- ---------------------------------------------------------------------------
-- updated_at-Trigger
-- ---------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','users','settings','pricing_rules','recommendation_rules','products','product_specifications','projects']
  loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- Statuswechsel automatisch historisieren
create or replace function log_lead_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into project_status_history (lead_id, from_status, to_status)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status);
    new.last_activity_at = now();
  end if;
  return new;
end $$;
create trigger leads_status_history after insert on leads for each row execute function log_lead_status();
create trigger leads_status_history_upd before update of status on leads for each row execute function log_lead_status();

-- Preis-Historie unveränderlich halten
create or replace function forbid_price_mutation() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or new.amount_cents is distinct from old.amount_cents or new.valid_from is distinct from old.valid_from then
    raise exception 'Preise sind historisiert: neue Zeile anlegen statt ändern/löschen';
  end if;
  return new;
end $$;
create trigger product_prices_immutable before update or delete on product_prices for each row execute function forbid_price_mutation();
create trigger installation_prices_immutable before update or delete on installation_prices for each row execute function forbid_price_mutation();

-- ---------------------------------------------------------------------------
-- Row Level Security: alles gesperrt, Zugriff ausschließlich serverseitig.
-- (Mitarbeiter-Policies auf Basis auth.uid() folgen in Phase 5, sobald Supabase Auth aktiv ist.)
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys'
  loop
    execute format('alter table %I enable row level security', r.tablename);
  end loop;
end $$;
