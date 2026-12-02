-- ROTH Mähroboter-Gartenplaner – Initiales Schema
-- Ziel: PostgreSQL 16 mit PostGIS 3 im Docker-Container auf dem World4you vServer.
--
-- Grundsatz: KEINE Kunden- und Projektdaten. Planungen bleiben im Browser des Kunden,
-- Anfragen gehen als E-Mail mit PDF an das Büro und werden nicht gespeichert.
-- Die Datenbank enthält nur Stammdaten für den Admin-Bereich:
-- Produkte, Preise, Regeln, Einstellungen, Mitarbeiter-Logins, Protokoll und Adresspunkte.
--
-- Konventionen:
--   * Geldbeträge als bigint in Cent (brutto, sofern nicht *_net_cents).
--   * Geometrien in EPSG:4326.
--   * Mandantenfähigkeit vorbereitet über organization_id (White-Label), im MVP genau eine Organisation.
--   * Unbekannte technische Werte = NULL + Status "unknown" in product_specifications (nie erfundene Defaults).
--   * Zugriff nur aus dem App-Container (eigener DB-Benutzer, Port nicht öffentlich).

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
  email text not null,
  display_name text not null,
  password_hash text not null,                 -- scrypt, nie Klartext
  role user_role not null default 'sales',
  active boolean not null default true,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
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
-- Protokoll (nur Mitarbeiteraktionen im Admin-Bereich)
-- ---------------------------------------------------------------------------
create table audit_logs (
  id bigserial primary key,
  organization_id uuid references organizations(id),
  actor_user_id uuid references users(id),
  actor_kind text not null check (actor_kind in ('staff', 'system')),
  action text not null,                        -- z. B. 'product.price.update', 'user.role.change', 'logo.upload'
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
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
  foreach t in array array['organizations','users','settings','pricing_rules','recommendation_rules','products','product_specifications']
  loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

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
