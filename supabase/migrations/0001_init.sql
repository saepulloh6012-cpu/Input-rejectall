-- Skema target Supabase. BELUM diterapkan ke project mana pun; aplikasi masih memakai IndexedDB.
create type peran as enum ('PIC','SPV','Admin','Manager');
create type status_temuan as enum ('Menunggu SPV','Menunggu Admin','Tervalidasi','Ditolak');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  nama text not null, peran peran not null, plant text not null
);
create table master (id int primary key default 1 check (id = 1), data jsonb not null);
create table temuan (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references profiles,
  plant text not null,
  status status_temuan not null default 'Menunggu SPV',
  alasan text,
  data jsonb not null,
  foto_path text,
  created_at timestamptz not null default now()
);
create index temuan_plant_status on temuan (plant, status, created_at desc);
create index temuan_owner on temuan (created_by, created_at desc);

-- security definer agar policy profiles tidak rekursif
create function my_peran() returns peran language sql stable security definer set search_path = public
  as $$ select peran from profiles where id = auth.uid() $$;
create function my_plant() returns text language sql stable security definer set search_path = public
  as $$ select plant from profiles where id = auth.uid() $$;

alter table profiles enable row level security;
alter table master enable row level security;
alter table temuan enable row level security;

create policy profiles_read on profiles for select to authenticated using (id = auth.uid() or my_peran() = 'Admin');
create policy profiles_admin on profiles for all to authenticated using (my_peran() = 'Admin') with check (my_peran() = 'Admin');
create policy master_read on master for select to authenticated using (my_peran() is not null);
create policy master_admin on master for all to authenticated using (my_peran() = 'Admin') with check (my_peran() = 'Admin');

create policy temuan_read on temuan for select to authenticated using (
  my_peran() in ('Admin','Manager') or (my_peran() = 'SPV' and plant = my_plant()) or (my_peran() = 'PIC' and created_by = auth.uid()));
create policy temuan_input on temuan for insert to authenticated with check (
  my_peran() = 'PIC' and created_by = auth.uid() and plant = my_plant() and status = 'Menunggu SPV' and alasan is null);
create policy temuan_spv on temuan for update to authenticated
  using (my_peran() = 'SPV' and plant = my_plant() and status = 'Menunggu SPV')
  with check (my_peran() = 'SPV' and plant = my_plant() and (status = 'Menunggu Admin' or (status = 'Ditolak' and coalesce(trim(alasan),'') <> '')));
create policy temuan_admin on temuan for update to authenticated
  using (my_peran() = 'Admin' and status = 'Menunggu Admin')
  with check (my_peran() = 'Admin' and (status = 'Tervalidasi' or (status = 'Ditolak' and coalesce(trim(alasan),'') <> '')));

revoke all on profiles, master, temuan from anon, authenticated;
grant select, insert, update, delete on profiles, master to authenticated;
grant select, insert on temuan to authenticated;
grant update (status, alasan) on temuan to authenticated; -- isi temuan tidak bisa diubah
