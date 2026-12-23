-- Sudah diterapkan di proyek Supabase "wara" pada 19 Desember 2026.
-- Tautan tagihan utang yang bisa dibuka pelanggan tanpa akun, dan bayaran yang
-- mereka laporkan. Pelanggan hanya lewat get_bill dan claim_bill_payment;
-- tabelnya sendiri hanya bisa dibaca dan diubah pemilik warung (RLS).

create table public.bill_links (
  token text primary key check (char_length(token) between 20 and 64),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  customer_key text not null check (char_length(customer_key) between 1 and 120),
  data jsonb not null,
  remaining integer not null check (remaining >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, customer_key)
);

create table public.bill_claims (
  id uuid primary key default gen_random_uuid(),
  token text not null references public.bill_links (token) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  customer_key text not null,
  amount integer not null check (amount > 0 and amount <= 100000000),
  status text not null default 'menunggu' check (status in ('menunggu', 'diterima', 'ditolak')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index bill_claims_user_status_idx on public.bill_claims (user_id, status);
create index bill_claims_token_idx on public.bill_claims (token, created_at desc);

alter table public.bill_links enable row level security;
alter table public.bill_claims enable row level security;

create policy "Pemilik membaca tautannya" on public.bill_links for select to authenticated using ((select auth.uid()) = user_id);
create policy "Pemilik membuat tautannya" on public.bill_links for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Pemilik mengubah tautannya" on public.bill_links for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Pemilik menghapus tautannya" on public.bill_links for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Pemilik membaca cicilan" on public.bill_claims for select to authenticated using ((select auth.uid()) = user_id);
create policy "Pemilik mengubah cicilan" on public.bill_claims for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.get_bill(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'data', l.data,
    'remaining', l.remaining,
    'updatedAt', l.updated_at,
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('amount', c.amount, 'status', c.status, 'at', c.created_at) order by c.created_at desc)
      from (select * from public.bill_claims c2 where c2.token = l.token order by c2.created_at desc limit 5) c
    ), '[]'::jsonb)
  )
  from public.bill_links l
  where l.token = p_token and char_length(p_token) between 20 and 64;
$$;

create or replace function public.claim_bill_payment(p_token text, p_amount integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_link public.bill_links%rowtype;
  v_pending integer;
  v_count integer;
begin
  select * into v_link from public.bill_links where token = p_token and char_length(p_token) between 20 and 64;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'tidak_ada');
  end if;
  select coalesce(sum(amount), 0), count(*) into v_pending, v_count
    from public.bill_claims where token = p_token and status = 'menunggu';
  if v_count >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'terlalu_banyak');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > v_link.remaining - v_pending then
    return jsonb_build_object('ok', false, 'reason', 'nominal');
  end if;
  insert into public.bill_claims (token, user_id, customer_key, amount)
    values (p_token, v_link.user_id, v_link.customer_key, p_amount);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.get_bill(text) from public;
revoke all on function public.claim_bill_payment(text, integer) from public;
grant execute on function public.get_bill(text) to anon, authenticated;
grant execute on function public.claim_bill_payment(text, integer) to anon, authenticated;
