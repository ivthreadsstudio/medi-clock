-- Medi-Clock online database.
-- Browsers can't read or write any table directly. Everything goes through the
-- functions at the bottom, and each one checks who is asking.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users(id),
  name text not null check (length(name) between 2 and 80 and name !~ '[<>]'),
  active boolean not null default false,
  next_bill integer not null default 1001,
  created_at timestamptz not null default now()
);
create table public.reviewers (user_id uuid primary key references auth.users(id) on delete cascade);
create sequence public.medicine_id_seq start 1000000;
create table public.medicines (
  id integer primary key default nextval('public.medicine_id_seq'),
  name text not null check (length(name) between 1 and 40),
  co text not null check (length(co) between 1 and 50),
  gen text not null check (length(gen) between 1 and 60),
  mg text not null check (length(mg) between 1 and 30),
  form text not null check (form in ('tablet','capsule','syrup')),
  bottle integer check (bottle between 10 and 1000),
  str text, nomatch boolean not null default false, c text, c2 text,
  use_en text not null default '' check (length(use_en) <= 250), use_ne text not null default '' check (length(use_ne) <= 250),
  care_en text not null default '' check (length(care_en) <= 250), care_ne text not null default '' check (length(care_ne) <= 250),
  photo text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  added_by uuid references public.pharmacies(id),
  reviewed_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  check ((form = 'syrup') = (bottle is not null)),
  check (name || co || gen || mg || use_en || use_ne || care_en || care_ne !~ '[<>]')
);
create table public.prices (
  pharmacy_id uuid references public.pharmacies(id) on delete cascade,
  medicine_id integer references public.medicines(id),
  price numeric(10,2) not null check (price >= 0),
  primary key (pharmacy_id, medicine_id)
);
create table public.batches (
  id bigint generated always as identity primary key,
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  medicine_id integer not null references public.medicines(id),
  no text not null check (length(no) between 1 and 25 and no !~ '[<>"''&]'),
  exp date not null check (extract(day from exp) = 1),
  qty integer not null check (qty >= 0),
  cost numeric(10,2) check (cost >= 0)
);
create unique index batches_one_no on public.batches (pharmacy_id, medicine_id, lower(no));
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id),
  request uuid not null,
  no integer not null,
  items jsonb not null,          -- no patient name is ever stored
  disc numeric(5,2) not null, sub numeric(12,2) not null, total numeric(12,2) not null,
  created_at timestamptz not null default now(),
  unique (pharmacy_id, no), unique (pharmacy_id, request)
);
create index bills_items on public.bills using gin (items jsonb_path_ops);
create table public.prescriptions (
  token text primary key,
  bill_id uuid not null unique references public.bills(id) on delete cascade,
  items jsonb not null,
  expires_at timestamptz not null
);
create table private.sample_stock (medicine_id integer primary key references public.medicines(id), price numeric not null, qty integer not null);

alter table public.pharmacies enable row level security;
alter table public.reviewers enable row level security;
alter table public.medicines enable row level security;
alter table public.prices enable row level security;
alter table public.batches enable row level security;
alter table public.bills enable row level security;
alter table public.prescriptions enable row level security;
alter table private.sample_stock enable row level security;
revoke all on public.pharmacies, public.reviewers, public.medicines, public.prices, public.batches, public.bills, public.prescriptions from anon, authenticated;
revoke all on private.sample_stock from public, anon, authenticated;
revoke all on sequence public.medicine_id_seq from public, anon, authenticated;

-- ---------- helpers
create function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kathmandu')::date $$;
create function private.is_reviewer() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.reviewers where user_id = (select auth.uid())) $$;
-- The caller's pharmacy, only if it has been switched on
create function private.my_pharmacy() returns uuid language sql stable security definer set search_path = '' as
$$ select id from public.pharmacies where owner = (select auth.uid()) and active $$;
create function private.need_pharmacy() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare p uuid := private.my_pharmacy();
begin if p is null then raise exception 'Your pharmacy is not switched on yet.'; end if; return p; end $$;
create function private.can_sell(m public.medicines, p uuid) returns boolean language sql immutable set search_path = '' as
$$ select m.status = 'approved' or (m.status = 'pending' and m.added_by = p) $$;
create function private.squash(t text) returns text language sql immutable set search_path = '' as $$ select lower(regexp_replace(t, '\s+', '', 'g')) $$;

-- ---------- what the billing software may do
create function public.create_pharmacy(p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please log in.'; end if;
  insert into public.pharmacies (owner, name, active) values (auth.uid(), trim(p_name), private.is_reviewer());
exception when unique_violation then raise exception 'You already have a pharmacy.';
end $$;

create function public.my_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ph public.pharmacies; rev boolean := private.is_reviewer();
begin
  if auth.uid() is null then raise exception 'Please log in.'; end if;
  select * into ph from public.pharmacies where owner = auth.uid();
  return jsonb_build_object(
    'reviewer', rev,
    'pharmacy', case when ph.id is null then null else jsonb_build_object('id', ph.id, 'name', ph.name, 'active', ph.active) end,
    'medicines', case when ph.active then (select coalesce(jsonb_agg(to_jsonb(m) - 'added_by' - 'reviewed_by' || jsonb_build_object('mine', m.added_by is not distinct from ph.id, 'price', pr.price,
        'sold', m.added_by = ph.id and exists (select 1 from public.bills b where b.items @> jsonb_build_array(jsonb_build_object('id', m.id)))) order by m.id), '[]')
      from public.medicines m left join public.prices pr on pr.medicine_id = m.id and pr.pharmacy_id = ph.id where m.status = 'approved' or m.added_by = ph.id) else '[]' end,
    'batches', case when ph.active then (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'med', b.medicine_id, 'no', b.no, 'exp', to_char(b.exp, 'YYYY-MM'), 'qty', b.qty, 'cost', b.cost) order by b.exp, b.id), '[]')
      from public.batches b where b.pharmacy_id = ph.id and b.qty > 0) else '[]' end,
    'bills', case when ph.active then (select coalesce(jsonb_agg(jsonb_build_object('no', b.no, 'items', b.items, 'total', b.total, 'at', b.created_at) order by b.no), '[]')
      from public.bills b where b.pharmacy_id = ph.id and b.created_at > now() - interval '36 hours') else '[]' end,
    'review', case when rev then jsonb_build_object(
      'medicines', (select coalesce(jsonb_agg(to_jsonb(m) - 'added_by' - 'reviewed_by' || jsonb_build_object('from', x.name) order by m.updated_at), '[]') from public.medicines m join public.pharmacies x on x.id = m.added_by where m.status = 'pending'),
      'pharmacies', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.created_at), '[]') from public.pharmacies x where not x.active)) end);
end $$;

create function public.set_price(p_med integer, p_price numeric) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := private.need_pharmacy(); m public.medicines;
begin
  select * into m from public.medicines where id = p_med;
  if m.id is null or not private.can_sell(m, p) then raise exception 'This medicine is not available.'; end if;
  if p_price is null or p_price < 0 or p_price >= 1000000 then raise exception 'Enter a selling price.'; end if;
  insert into public.prices values (p, p_med, p_price) on conflict (pharmacy_id, medicine_id) do update set price = excluded.price;
end $$;

create function public.save_medicine(p_id integer, p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare ph uuid := private.need_pharmacy(); o public.medicines; n public.medicines; k text;
begin
  perform 1 from public.pharmacies where id = ph for update;
  foreach k in array array['name','co','gen','mg','use_en','use_ne','care_en','care_ne'] loop p := p || jsonb_build_object(k, trim(regexp_replace(coalesce(p->>k, ''), '\s+', ' ', 'g'))); end loop;
  n := jsonb_populate_record(null::public.medicines, p);
  if n.photo is null or n.photo !~ ('^' || ph || '/[0-9a-f-]{36}\.jpg$') then raise exception 'Add a photo of the packet first.'; end if;
  if n.form is distinct from 'syrup' then n.bottle := null; end if;
  if exists (select 1 from public.medicines m where m.id is distinct from p_id and (m.status = 'approved' or m.added_by = ph) and private.squash(m.name || '|' || m.mg || '|' || m.co) = private.squash(n.name || '|' || n.mg || '|' || n.co) and m.form = n.form and m.bottle is not distinct from n.bottle)
    then raise exception 'This medicine is already in the list. Use Add stock instead.'; end if;
  if p_id is null then
    if (select count(*) from public.medicines where added_by = ph and status = 'pending') >= 200 then raise exception 'Too many medicines are waiting for approval.'; end if;
    insert into public.medicines (name, co, gen, mg, form, bottle, use_en, use_ne, care_en, care_ne, photo, added_by)
      values (n.name, n.co, n.gen, n.mg, n.form, n.bottle, n.use_en, n.use_ne, n.care_en, n.care_ne, n.photo, ph) returning id into p_id;
  else
    select * into o from public.medicines where id = p_id for update;
    if o.id is null or o.added_by is distinct from ph or o.status <> 'pending' then raise exception 'This medicine can no longer be changed.'; end if;
    if (o.name, o.co, o.gen, o.mg, o.form, o.bottle) is distinct from (n.name, n.co, n.gen, n.mg, n.form, n.bottle)
       and exists (select 1 from public.bills b where b.items @> jsonb_build_array(jsonb_build_object('id', p_id))) then raise exception 'It has been sold, so the name and strength are locked.'; end if;
    update public.medicines set name = n.name, co = n.co, gen = n.gen, mg = n.mg, form = n.form, bottle = n.bottle, use_en = n.use_en, use_ne = n.use_ne, care_en = n.care_en, care_ne = n.care_ne, photo = n.photo, updated_at = clock_timestamp() where id = p_id;
  end if;
  perform public.set_price(p_id, (p->>'price')::numeric);
  return p_id;
end $$;

create function public.add_batch(p_med integer, p_no text, p_exp text, p_qty integer, p_cost numeric, p_price numeric) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := private.need_pharmacy(); m public.medicines; b public.batches; e date;
begin
  perform 1 from public.pharmacies where id = p for update;
  select * into m from public.medicines where id = p_med;
  if m.id is null or not private.can_sell(m, p) then raise exception 'This medicine is not available.'; end if;
  if p_exp !~ '^20\d\d-(0[1-9]|1[0-2])$' then raise exception 'Check the expiry date.'; end if;
  e := (p_exp || '-01')::date;
  if e + interval '1 month' <= private.today() then raise exception 'This batch has already expired. Do not add it.'; end if;
  if p_qty is null or p_qty not between 1 and 100000 then raise exception 'Check the quantity.'; end if;
  if p_price is not null then perform public.set_price(p_med, p_price); end if;
  if not exists (select 1 from public.prices where pharmacy_id = p and medicine_id = p_med) then raise exception 'Enter a selling price.'; end if;
  select * into b from public.batches where pharmacy_id = p and medicine_id = p_med and lower(no) = lower(trim(p_no));
  if b.id is null then insert into public.batches (pharmacy_id, medicine_id, no, exp, qty, cost) values (p, p_med, trim(p_no), e, p_qty, p_cost);
  elsif b.exp <> e then raise exception 'Batch % is already saved with another expiry date. Check the packet.', b.no;
  else update public.batches set qty = qty + p_qty where id = b.id; end if;
end $$;

create function public.remove_batch(p_batch bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := private.need_pharmacy();
begin update public.batches set qty = 0 where id = p_batch and pharmacy_id = p; if not found then raise exception 'Batch not found.'; end if; end $$;

create function public.make_bill(p_request uuid, p_items jsonb, p_disc numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p uuid := private.need_pharmacy(); ph public.pharmacies; old public.bills; x jsonb; m public.medicines; b public.batches; pr numeric; amt numeric; days int; food int; slots int[]; need int; take int; used jsonb;
  outp jsonb := '[]'; seen int[] := '{}'; sub numeric := 0; tot numeric; longest int := 0; bid uuid; tok text;
begin
  select * into ph from public.pharmacies where id = p for update;   -- one bill at a time for each pharmacy
  -- The same request sent twice (bad internet) must not sell twice
  select * into old from public.bills where pharmacy_id = p and request = p_request;
  if old.id is not null then return jsonb_build_object('no', old.no, 'at', old.created_at, 'items', old.items, 'sub', old.sub, 'total', old.total, 'disc', old.disc, 'token', (select token from public.prescriptions where bill_id = old.id)); end if;
  if p_request is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'The bill is empty.'; end if;
  if p_disc is null or p_disc not between 0 and 100 then raise exception 'Check the discount.'; end if;
  for x in select value from jsonb_array_elements(p_items) loop
    select * into m from public.medicines where id = (x->>'id')::int;
    if m.id is null or not private.can_sell(m, p) or m.id = any(seen) then raise exception 'One medicine on this bill is not available.'; end if;
    seen := seen || m.id;
    amt := (x->>'amt')::numeric; days := (x->>'days')::int; food := (x->>'food')::int;
    select array_agg(distinct v::int order by v::int) into slots from jsonb_array_elements_text(x->'slots') v;
    if amt is null or not amt = any (case m.form when 'tablet' then array[0.5,1,1.5,2] when 'capsule' then array[1,2]::numeric[] else array[2.5,5,10,15] end)
       or days is null or days not between 1 and 90 or food is null or food not between 0 and 3 or slots is null or not slots <@ array[0,1,2,3] then raise exception 'Check the dose of %.', m.name; end if;
    select price into pr from public.prices where pharmacy_id = p and medicine_id = m.id;
    if pr is null then raise exception 'Set a price for % first.', m.name; end if;
    need := ceil(amt * cardinality(slots) * days / coalesce(m.bottle, 1)); sub := sub + need * pr; longest := greatest(longest, days);
    outp := outp || jsonb_build_object('id', m.id, 'amt', amt, 'slots', to_jsonb(slots), 'food', food, 'days', days, 'qty', need, 'price', pr);
    used := '[]';
    -- Only batches that outlast the course, first to expire first
    for b in select * from public.batches where pharmacy_id = p and medicine_id = m.id and qty > 0 and (exp + interval '1 month')::date - private.today() > days order by exp, id loop
      exit when need = 0; take := least(need, b.qty); need := need - take;
      update public.batches set qty = qty - take where id = b.id; used := used || jsonb_build_object('no', b.no, 'qty', take);
    end loop;
    if need > 0 then raise exception 'Not enough % in stock for the whole course.', m.name || ' ' || m.mg; end if;
    outp := jsonb_set(outp, array[(jsonb_array_length(outp) - 1)::text, 'from'], used);
  end loop;
  tot := sub - round(sub * p_disc / 100, 2);
  update public.pharmacies set next_bill = next_bill + 1 where id = p;
  insert into public.bills (pharmacy_id, request, no, items, disc, sub, total) values (p, p_request, ph.next_bill, outp, p_disc, sub, tot) returning id into bid;
  tok := translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_');
  insert into public.prescriptions values (tok, bid, (select jsonb_agg(jsonb_build_object('id', i->'id', 'amt', i->'amt', 'slots', i->'slots', 'food', i->'food', 'days', i->'days')) from jsonb_array_elements(outp) i), now() + make_interval(days => longest + 7));
  return jsonb_build_object('no', ph.next_bill, 'at', now(), 'items', outp, 'sub', sub, 'total', tot, 'disc', p_disc, 'token', tok);
end $$;

create function public.load_sample_stock() returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := private.need_pharmacy();
begin
  perform 1 from public.pharmacies where id = p for update;
  if exists (select 1 from public.batches where pharmacy_id = p) then raise exception 'You already have stock.'; end if;
  insert into public.prices select p, medicine_id, price from private.sample_stock on conflict do nothing;
  insert into public.batches (pharmacy_id, medicine_id, no, exp, qty)
    select p, medicine_id, 'S' || medicine_id || '-A', (date_trunc('month', private.today()) + make_interval(months => 12 + medicine_id))::date, qty from private.sample_stock where medicine_id <> 3
    union all select p, 3, 'S3-A', (date_trunc('month', private.today()) + interval '1 month')::date, 40
    union all select p, 3, 'S3-B', (date_trunc('month', private.today()) + interval '16 months')::date, 210;
end $$;

-- ---------- reviewer only
create function public.review_medicine(p_id integer, p_ok boolean, p_seen timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_reviewer() then raise exception 'Only a reviewer can do this.'; end if;
  -- p_seen makes sure nothing was changed after the reviewer looked at it
  update public.medicines set status = case when p_ok then 'approved' else 'rejected' end, reviewed_by = auth.uid() where id = p_id and status = 'pending' and updated_at = p_seen and p_ok is not null;
  if not found then raise exception 'This medicine changed since you opened it. Look at it again.'; end if;
end $$;
create function public.activate_pharmacy(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin if not private.is_reviewer() then raise exception 'Only a reviewer can do this.'; end if; update public.pharmacies set active = true where id = p_id; end $$;

-- ---------- the only thing a patient's phone may do: open one prescription with its private code
create function public.get_prescription(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy', ph.name, 'items', r.items, 'medicines',
    (select jsonb_agg(to_jsonb(m) - 'added_by' - 'reviewed_by' - 'status' - 'updated_at') from public.medicines m where m.id in (select (i->>'id')::int from jsonb_array_elements(r.items) i)))
  from public.prescriptions r join public.bills b on b.id = r.bill_id join public.pharmacies ph on ph.id = b.pharmacy_id
  where r.token = p_token and r.expires_at > now() $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_pharmacy() to authenticated;
revoke all on function public.create_pharmacy(text), public.my_data(), public.set_price(integer, numeric), public.save_medicine(integer, jsonb), public.add_batch(integer, text, text, integer, numeric, numeric), public.remove_batch(bigint), public.make_bill(uuid, jsonb, numeric), public.load_sample_stock(), public.review_medicine(integer, boolean, timestamptz), public.activate_pharmacy(uuid), public.get_prescription(text) from public, anon, authenticated;
grant execute on function public.create_pharmacy(text), public.my_data(), public.set_price(integer, numeric), public.save_medicine(integer, jsonb), public.add_batch(integer, text, text, integer, numeric, numeric), public.remove_batch(bigint), public.make_bill(uuid, jsonb, numeric), public.load_sample_stock(), public.review_medicine(integer, boolean, timestamptz), public.activate_pharmacy(uuid) to authenticated;
grant execute on function public.get_prescription(text) to anon, authenticated;

-- ---------- packet photos: anyone can view, a pharmacy can add only to its own folder, nobody can swap one later
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('packets', 'packets', true, 400000, array['image/jpeg']);
create policy "pharmacy adds its own packet photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'packets' and (storage.foldername(name))[1] = (select private.my_pharmacy())::text);
