-- Banco de dados do cardápio digital (Supabase / Postgres).
-- Rode este arquivo uma vez no SQL Editor do projeto e depois o seed.sql.
--
-- Segurança:
--   * qualquer pessoa pode LER o cardápio (é público);
--   * só quem está na tabela "administradores" pode ALTERAR.
--   Depois de criar o usuário do dono em Authentication > Users, rode:
--     insert into administradores (user_id) select id from auth.users where email = 'email-do-dono@exemplo.com';
--   E desligue novos cadastros em Authentication > Sign In / Providers > "Allow new users to sign up".

create table if not exists restaurante (
  id         int primary key default 1 check (id = 1),
  nome       text not null default '',
  subtitulo  text not null default '',
  instagram  text not null default '',
  whatsapp   text not null default '',
  endereco   text not null default '',
  horario    text not null default '',
  mapa       text not null default '',
  aviso      text not null default 'Imagens ilustrativas'
);

create table if not exists categorias (
  id          text primary key,
  nome        text not null,
  descricao   text not null default '',
  icone       text not null default '',
  ordem       int  not null default 0,
  dia_semana  int  check (dia_semana between 0 and 6),   -- 0 = domingo
  layout      text not null default 'grande' check (layout in ('grande', 'compacto')),
  ativo       boolean not null default true
);

create table if not exists itens (
  id             text primary key,
  categoria      text not null references categorias (id) on update cascade on delete restrict,
  nome           text not null,
  descricao      text not null default '',
  foto           text not null default '',
  precos         jsonb not null default '[]'::jsonb,       -- [{"rotulo": "500g", "valor": 90}]
  selos          text[] not null default '{}',
  destaque       boolean not null default false,
  disponivel     boolean not null default true,
  ordem          int not null default 0,
  conferir       text,                                     -- anotação interna do painel
  atualizado_em  timestamptz not null default now()
);

create index if not exists itens_categoria_idx on itens (categoria, ordem);

create table if not exists administradores (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Atualiza "atualizado_em" sozinho
create or replace function tocar_atualizado_em() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists itens_atualizado_em on itens;
create trigger itens_atualizado_em before update on itens
  for each row execute function tocar_atualizado_em();

-- Quem pode editar
create or replace function eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores where user_id = (select auth.uid()));
$$;

alter table restaurante     enable row level security;
alter table categorias      enable row level security;
alter table itens           enable row level security;
alter table administradores enable row level security;

drop policy if exists "leitura publica" on restaurante;
drop policy if exists "admin altera"   on restaurante;
create policy "leitura publica" on restaurante for select using (true);
create policy "admin altera"    on restaurante for all to authenticated using ((select eh_admin())) with check ((select eh_admin()));

drop policy if exists "leitura publica" on categorias;
drop policy if exists "admin altera"   on categorias;
create policy "leitura publica" on categorias for select using (true);
create policy "admin altera"    on categorias for all to authenticated using ((select eh_admin())) with check ((select eh_admin()));

drop policy if exists "leitura publica" on itens;
drop policy if exists "admin altera"   on itens;
create policy "leitura publica" on itens for select using (true);
create policy "admin altera"    on itens for all to authenticated using ((select eh_admin())) with check ((select eh_admin()));

drop policy if exists "admin ve a si mesmo" on administradores;
create policy "admin ve a si mesmo" on administradores for select to authenticated using (user_id = (select auth.uid()));

-- A anotação interna "conferir" não fica visível para o público
revoke select (conferir) on itens from anon;

-- Fotos enviadas pelo painel
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do update set public = true;

drop policy if exists "admin envia fotos"   on storage.objects;
drop policy if exists "admin troca fotos"   on storage.objects;
drop policy if exists "admin apaga fotos"   on storage.objects;
create policy "admin envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (select public.eh_admin()));
create policy "admin troca fotos" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (select public.eh_admin()));
create policy "admin apaga fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (select public.eh_admin()));
