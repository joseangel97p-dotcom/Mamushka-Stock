-- MAMUSHKA: esquema inicial. Ejecutar en Supabase SQL Editor.
create extension if not exists pgcrypto;
create sequence if not exists public.mamushka_internal_code_seq start 1;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  normalized_name text generated always as (lower(trim(name))) stored,
  tax_id text,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  unique(normalized_name)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  internal_code text not null unique default ('MAM-' || lpad(nextval('public.mamushka_internal_code_seq')::text, 7, '0')),
  supplier_id uuid references public.suppliers(id),
  supplier_code text,
  name text not null,
  description text,
  category text check (category is null or category in ('Jean','Remera','Campera','Buzo','Vestido','Zapatillas','Botas','Accesorios','Otro')),
  brand text,
  season text,
  observations text,
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_name_idx on public.products using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(supplier_code,'') || ' ' || coalesce(internal_code,'')));
create index if not exists products_supplier_idx on public.products(supplier_id);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  color text,
  size text,
  color_key text generated always as (lower(trim(coalesce(color,'')))) stored,
  size_key text generated always as (lower(trim(coalesce(size,'')))) stored,
  quantity integer not null default 0 check(quantity >= 0),
  supplier_unit_cost numeric(14,2) not null default 0 check(supplier_unit_cost >= 0),
  final_unit_cost numeric(14,2) not null default 0 check(final_unit_cost >= 0),
  sale_price_with_tax numeric(14,2) not null default 0 check(sale_price_with_tax >= 0),
  card_price numeric(14,2) not null default 0 check(card_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id,color_key,size_key)
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  invoice_date date,
  document_number text,
  document_path text not null,
  document_hash text,
  freight numeric(14,2) not null default 0 check(freight >= 0),
  total_cost numeric(14,2) not null default 0 check(total_cost >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index if not exists purchases_document_hash_unique on public.purchases(document_hash) where document_hash is not null;
create unique index if not exists purchases_supplier_document_unique on public.purchases(supplier_id,document_number) where document_number is not null and document_number <> '';

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid not null references public.product_variants(id),
  supplier_code text,
  description text not null,
  unit_cost numeric(14,2) not null check(unit_cost >= 0),
  quantity integer not null check(quantity > 0),
  freight_allocated numeric(14,2) not null default 0,
  final_unit_cost numeric(14,2) not null,
  sale_price_with_tax numeric(14,2) not null,
  card_price numeric(14,2) not null,
  raw_extraction jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists purchase_items_product_idx on public.purchase_items(product_id,created_at desc);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id),
  purchase_id uuid references public.purchases(id),
  movement_type text not null check(movement_type in ('purchase','adjustment','sale','return')),
  quantity_delta integer not null,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  id integer primary key default 1 check(id=1),
  iva_rate numeric(7,4) not null default 0.21 check(iva_rate>=0),
  margin_multiplier numeric(10,4) not null default 2 check(margin_multiplier>0),
  card_surcharge numeric(7,4) not null default 0.05 check(card_surcharge>=0),
  rounding_increment numeric(14,2) not null default 500 check(rounding_increment>0),
  updated_at timestamptz not null default now()
);
insert into public.app_settings(id) values(1) on conflict(id) do nothing;

create or replace function public.adjust_variant_stock(p_variant_id uuid,p_delta integer,p_reason text default 'Ajuste manual') returns integer
language plpgsql security invoker set search_path=public as $$
declare new_quantity integer;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  update public.product_variants set quantity=quantity+p_delta,updated_at=now()
  where id=p_variant_id and quantity+p_delta>=0 returning quantity into new_quantity;
  if new_quantity is null then raise exception 'Variante inexistente o stock insuficiente'; end if;
  insert into public.stock_movements(variant_id,movement_type,quantity_delta,reason,created_by)
  values(p_variant_id,'adjustment',p_delta,p_reason,auth.uid());
  return new_quantity;
end $$;

-- Toda la confirmación de compra ocurre en una transacción PostgreSQL.
create or replace function public.import_purchase_atomic(
  p_supplier_name text,p_invoice_date date,p_document_number text,p_document_path text,p_document_hash text,p_freight numeric,p_items jsonb
) returns jsonb language plpgsql security invoker set search_path=public as $$
declare
  v_supplier_id uuid; v_purchase_id uuid; v_item jsonb; v_product_id uuid; v_variant_id uuid;
  v_qty integer; v_unit numeric; v_total numeric:=0; v_count integer:=0; v_old_qty integer; v_freight_sum numeric:=0;
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if p_supplier_name is null or trim(p_supplier_name)='' then raise exception 'Falta proveedor'; end if;
  if p_document_path is null or trim(p_document_path)='' then raise exception 'Falta documento original'; end if;
  if p_document_hash is null or p_document_hash !~ '^[a-f0-9]{64}$' then raise exception 'Huella de documento inválida'; end if;
  if exists(select 1 from public.purchases where document_hash=p_document_hash) then raise exception 'Este archivo ya fue importado anteriormente'; end if;
  if p_freight<0 then raise exception 'Transporte inválido'; end if;
  insert into public.suppliers(name) values(trim(p_supplier_name))
  on conflict(normalized_name) do update set name=excluded.name returning id into v_supplier_id;
  if p_document_number is not null and trim(p_document_number)<>'' and exists(select 1 from public.purchases where supplier_id=v_supplier_id and document_number=trim(p_document_number)) then
    raise exception 'Esta factura ya fue importada para el proveedor seleccionado';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty:=nullif(v_item->>'quantity','')::integer; v_unit:=nullif(v_item->>'unit_price','')::numeric;
    if v_qty is null or v_qty<=0 or v_unit is null or v_unit<=0 or coalesce(v_item->>'description','')='' then raise exception 'Hay una línea sin descripción, costo o cantidad válidos'; end if;
    v_freight_sum:=v_freight_sum+coalesce((v_item->>'freight_allocated')::numeric,0);
    v_total:=v_total+((v_item->>'final_unit_cost')::numeric*v_qty);
  end loop;
  if round(v_freight_sum,2)<>round(p_freight,2) then raise exception 'El flete distribuido no coincide con el transporte ingresado'; end if;
  insert into public.purchases(supplier_id,invoice_date,document_number,document_path,document_hash,freight,total_cost,created_by)
  values(v_supplier_id,p_invoice_date,nullif(trim(p_document_number),''),p_document_path,p_document_hash,p_freight,v_total,auth.uid()) returning id into v_purchase_id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty:=(v_item->>'quantity')::integer; v_unit:=(v_item->>'unit_price')::numeric;
    select id into v_product_id from public.products
      where supplier_id=v_supplier_id and name=trim(v_item->>'description')
      and ((nullif(v_item->>'supplier_code','') is null and supplier_code is null) or supplier_code=nullif(v_item->>'supplier_code',''))
      order by created_at limit 1;
    if v_product_id is null then
      insert into public.products(supplier_id,supplier_code,name,category,brand)
      values(v_supplier_id,nullif(v_item->>'supplier_code',''),trim(v_item->>'description'),
        case when v_item->>'category' in ('Jean','Remera','Campera','Buzo','Vestido','Zapatillas','Botas','Accesorios','Otro') then v_item->>'category' else null end,
        nullif(v_item->>'brand','')) returning id into v_product_id;
    end if;
    insert into public.product_variants(product_id,color,size,quantity,supplier_unit_cost,final_unit_cost,sale_price_with_tax,card_price)
    values(v_product_id,nullif(v_item->>'color',''),nullif(v_item->>'size',''),v_qty,v_unit,
      (v_item->>'final_unit_cost')::numeric,(v_item->>'sale_price_with_tax')::numeric,(v_item->>'card_price')::numeric)
    on conflict(product_id,color_key,size_key) do update set
      quantity=public.product_variants.quantity+excluded.quantity,
      supplier_unit_cost=excluded.supplier_unit_cost,final_unit_cost=excluded.final_unit_cost,
      sale_price_with_tax=excluded.sale_price_with_tax,card_price=excluded.card_price,updated_at=now()
    returning id,quantity into v_variant_id,v_old_qty;
    insert into public.purchase_items(purchase_id,product_id,variant_id,supplier_code,description,unit_cost,quantity,freight_allocated,final_unit_cost,sale_price_with_tax,card_price,raw_extraction)
    values(v_purchase_id,v_product_id,v_variant_id,nullif(v_item->>'supplier_code',''),trim(v_item->>'description'),v_unit,v_qty,
      coalesce((v_item->>'freight_allocated')::numeric,0),(v_item->>'final_unit_cost')::numeric,
      (v_item->>'sale_price_with_tax')::numeric,(v_item->>'card_price')::numeric,v_item);
    insert into public.stock_movements(variant_id,purchase_id,movement_type,quantity_delta,reason,created_by)
    values(v_variant_id,v_purchase_id,'purchase',v_qty,'Ingreso por compra',auth.uid());
    v_count:=v_count+1;
  end loop;
  return jsonb_build_object('purchaseId',v_purchase_id,'items',v_count,'supplierId',v_supplier_id);
end $$;

alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.app_settings enable row level security;

do $$ declare t text; begin
  foreach t in array array['suppliers','products','product_variants','purchases','purchase_items','stock_movements','app_settings'] loop
    execute format('drop policy if exists "authenticated full access" on public.%I',t);
    execute format('create policy "authenticated full access" on public.%I for all to authenticated using (true) with check (true)',t);
  end loop;
end $$;

grant usage, select on sequence public.mamushka_internal_code_seq to authenticated;
grant execute on function public.adjust_variant_stock(uuid,integer,text) to authenticated;
grant execute on function public.import_purchase_atomic(text,date,text,text,text,numeric,jsonb) to authenticated;

-- Bucket privado para facturas y fotografías.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('purchase-documents','purchase-documents',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists "authenticated documents access" on storage.objects;
create policy "authenticated documents access" on storage.objects for all to authenticated
using(bucket_id='purchase-documents') with check(bucket_id='purchase-documents');
