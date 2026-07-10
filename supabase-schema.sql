-- ============================================================
-- Moon Gate Co., Ltd — مخطط قاعدة البيانات (Supabase / Postgres)
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- المخزون ----------
create table if not exists inventory (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  qty numeric default 0,
  unit text,
  unit_cost numeric default 0,
  currency text default 'JOD',
  warehouse text,
  min_qty numeric default 0,
  created_at timestamptz default now()
);

create table if not exists movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references inventory(id) on delete cascade,
  item_name text,
  type text,
  qty numeric,
  date date,
  note text,
  created_at timestamptz default now()
);

-- ---------- الموردون ----------
create table if not exists vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text,
  city text,
  contact_person text,
  phone text,
  whatsapp text,
  wechat text,
  email text,
  bank text,
  notes text,
  created_at timestamptz default now()
);

create table if not exists vendor_invoices (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references vendors(id) on delete cascade,
  invoice_no text,
  date date,
  due_date date,
  description text,
  amount numeric default 0,
  currency text default 'JOD',
  status text default 'unpaid',
  created_at timestamptz default now()
);

create table if not exists vendor_payments (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references vendors(id) on delete cascade,
  date date,
  amount numeric default 0,
  currency text default 'JOD',
  method text default 'bank',
  created_at timestamptz default now()
);

-- ---------- العملاء ----------
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text,
  city text,
  contact_person text,
  phone text,
  whatsapp text,
  wechat text,
  email text,
  notes text,
  created_at timestamptz default now()
);

create table if not exists customer_invoices (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references customers(id) on delete cascade,
  invoice_no text,
  date date,
  due_date date,
  description text,
  amount numeric default 0,
  currency text default 'JOD',
  status text default 'unpaid',
  created_at timestamptz default now()
);

create table if not exists customer_payments (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references customers(id) on delete cascade,
  date date,
  amount numeric default 0,
  currency text default 'JOD',
  method text default 'bank',
  created_at timestamptz default now()
);

-- ---------- الشحن ----------
create table if not exists shipments (
  id uuid primary key default gen_random_uuid(),
  type text default 'sea',
  customer_id uuid references customers(id) on delete set null,
  carrier text,
  port_loading text,
  port_arrival text,
  bl_number text,
  container_no text,
  weight numeric,
  cbm numeric,
  ship_date date,
  arrival_date date,
  status text default 'booked',
  fees numeric,
  currency text default 'JOD',
  created_at timestamptz default now()
);

-- ============================================================
-- الصلاحيات (RLS)
-- ============================================================
alter table inventory enable row level security;
alter table movements enable row level security;
alter table vendors enable row level security;
alter table vendor_invoices enable row level security;
alter table vendor_payments enable row level security;
alter table customers enable row level security;
alter table customer_invoices enable row level security;
alter table customer_payments enable row level security;
alter table shipments enable row level security;

-- Drop existing policies first (to avoid "already exists" error)
drop policy if exists "authenticated full access" on inventory;
drop policy if exists "authenticated full access" on movements;
drop policy if exists "authenticated full access" on vendors;
drop policy if exists "authenticated full access" on vendor_invoices;
drop policy if exists "authenticated full access" on vendor_payments;
drop policy if exists "authenticated full access" on customers;
drop policy if exists "authenticated full access" on customer_invoices;
drop policy if exists "authenticated full access" on customer_payments;
drop policy if exists "authenticated full access" on shipments;

-- Create policies
create policy "authenticated full access" on inventory for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on movements for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on vendors for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on vendor_invoices for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on vendor_payments for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on customers for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on customer_invoices for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on customer_payments for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "authenticated full access" on shipments for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
