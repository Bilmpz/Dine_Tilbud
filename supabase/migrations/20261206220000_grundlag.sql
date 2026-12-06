-- Dine Tilbud · grundlag v1.0
--
-- Sikkerhedsmodel:
--   * Alle tabeller ligger i skemaet `privat`, som IKKE er udstillet i Data API'et.
--   * Det eneste, der er udstillet, er funktionerne `public.srv_*`. Hver af dem kræver
--     en servernøgle (kun dens SHA-256 ligger i databasen). Nøglen findes kun i
--     Vercel-miljøet, så browseren kan aldrig tale med databasen.
--   * Funktionerne gør præcis én ting hver – der findes ingen "kan alt"-nøgle.

create extension if not exists pg_trgm with schema extensions;

create schema if not exists privat;
revoke all on schema privat from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------------

create table privat.server_noegle (
  id boolean primary key default true check (id),
  sha256_hex text not null check (sha256_hex ~ '^[0-9a-f]{64}$'),
  oprettet timestamptz not null default now()
);

create table privat.tilbud (
  id text primary key check (char_length(id) between 1 and 200),
  butik text not null check (butik ~ '^[a-z0-9-]{2,40}$'),
  titel text not null check (char_length(titel) between 1 and 300),
  beskrivelse text check (beskrivelse is null or char_length(beskrivelse) <= 2000),
  maerke text check (maerke is null or char_length(maerke) <= 120),
  kategori text check (kategori is null or char_length(kategori) <= 120),
  pris numeric(10, 2) not null check (pris >= 0),
  foer_pris numeric(10, 2) check (foer_pris is null or foer_pris >= 0),
  besparelse_pct numeric(5, 1) generated always as (
    case
      when foer_pris is not null and foer_pris > 0 and foer_pris > pris
        then round((1 - pris / foer_pris) * 100, 1)
    end
  ) stored,
  maengde text check (maengde is null or char_length(maengde) <= 120),
  enhedspris numeric(10, 2) check (enhedspris is null or enhedspris >= 0),
  enhed text check (enhed is null or char_length(enhed) <= 20),
  gyldig_fra date,
  gyldig_til date,
  billede_url text check (billede_url is null or billede_url ~ '^https://'),
  link_url text check (link_url is null or link_url ~ '^https://'),
  godt_tilbud boolean not null default false,
  raa jsonb,
  hentet timestamptz not null default now(),
  soeg text generated always as (
    lower(
      titel || ' ' || coalesce(maerke, '') || ' ' || coalesce(kategori, '') || ' ' || coalesce(beskrivelse, '')
    )
  ) stored
);

create index tilbud_butik_idx on privat.tilbud (butik);
create index tilbud_gyldig_til_idx on privat.tilbud (gyldig_til);
create index tilbud_gode_idx on privat.tilbud (besparelse_pct desc nulls last) where godt_tilbud;
create index tilbud_soeg_trgm_idx on privat.tilbud using gin (soeg extensions.gin_trgm_ops);

-- Lille nøgle/værdi-lager: Goma-forbindelsen (krypteret af serveren), værktøjsliste, status.
create table privat.tilstand (
  navn text primary key check (navn ~ '^[a-z0-9_]{1,60}$'),
  vaerdi jsonb not null,
  opdateret timestamptz not null default now()
);

-- Opgavekø: synk og Goma-kald køres af serveren, én ad gangen.
create table privat.opgaver (
  id bigint generated always as identity primary key,
  type text not null check (type in ('synk', 'vaerktoejer', 'kald')),
  input jsonb not null default '{}'::jsonb,
  status text not null default 'ny' check (status in ('ny', 'i_gang', 'faerdig', 'fejl')),
  resultat jsonb,
  oprettet timestamptz not null default now(),
  startet timestamptz,
  afsluttet timestamptz
);
create index opgaver_aabne_idx on privat.opgaver (id) where status in ('ny', 'i_gang');

-- Tæller til rate limit. `spand` er en HMAC af IP-adressen – aldrig selve adressen.
create table privat.takst (
  spand text not null check (char_length(spand) <= 120),
  vindue timestamptz not null,
  antal integer not null default 1,
  primary key (spand, vindue)
);

alter table privat.server_noegle enable row level security;
alter table privat.tilbud enable row level security;
alter table privat.tilstand enable row level security;
alter table privat.opgaver enable row level security;
alter table privat.takst enable row level security;
-- Ingen policies med vilje: ingen rolle får rækker uden om srv_-funktionerne.

-- ---------------------------------------------------------------------------
-- Interne hjælpere (ikke udstillet)
-- ---------------------------------------------------------------------------

create function privat.kraev_noegle(p_noegle text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_noegle is null or not exists (
    select 1
    from privat.server_noegle n
    where n.sha256_hex = encode(sha256(convert_to(p_noegle, 'UTF8')), 'hex')
  ) then
    raise exception 'adgang_naegtet' using errcode = '42501';
  end if;
end;
$$;

create function privat.inden_for_takst(p_spand text, p_vindue_sek integer, p_max integer)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_vindue timestamptz := to_timestamp(floor(extract(epoch from now()) / p_vindue_sek) * p_vindue_sek);
  v_antal integer;
begin
  insert into privat.takst as t (spand, vindue, antal)
  values (p_spand, v_vindue, 1)
  on conflict (spand, vindue) do update set antal = t.antal + 1
  returning t.antal into v_antal;

  if random() < 0.02 then
    delete from privat.takst where vindue < now() - interval '1 day';
  end if;

  return v_antal <= p_max;
end;
$$;

revoke all on function privat.kraev_noegle(text) from public, anon, authenticated;
revoke all on function privat.inden_for_takst(text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Udstillede serverfunktioner
-- ---------------------------------------------------------------------------

-- Søg i tilbud. p_soegeord: et tilbud vises, hvis det matcher mindst ét ord.
create function public.srv_soeg_tilbud(
  p_noegle text,
  p_butikker text[] default null,
  p_soegeord text[] default null,
  p_kun_gode boolean default false,
  p_sortering text default 'besparelse',
  p_graense integer default 60,
  p_offset integer default 0,
  p_spand text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_idag date := (now() at time zone 'Europe/Copenhagen')::date;
  v_ord text[];
  v_graense integer := least(greatest(coalesce(p_graense, 60), 1), 120);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 5000);
  v_res jsonb;
begin
  perform privat.kraev_noegle(p_noegle);

  if p_spand is not null and not privat.inden_for_takst('soeg:' || p_spand, 60, 90) then
    return jsonb_build_object('fejl', 'for_mange_kald');
  end if;

  select array_agg(
           '%' || replace(replace(replace(lower(btrim(s)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
         )
    into v_ord
    from unnest(coalesce(p_soegeord, '{}'::text[])) as s
   where char_length(btrim(s)) between 2 and 60;

  with filtreret as (
    select t.*
    from privat.tilbud t
    where (p_butikker is null or cardinality(p_butikker) = 0 or t.butik = any (p_butikker))
      and (not coalesce(p_kun_gode, false) or t.godt_tilbud)
      and (t.gyldig_til is null or t.gyldig_til >= v_idag)
      and (v_ord is null or t.soeg like any (v_ord))
  ),
  side as (
    select
      f.*,
      row_number() over (
        order by
          case when p_sortering = 'pris' then f.pris end asc nulls last,
          case when p_sortering = 'udloeber' then f.gyldig_til end asc nulls last,
          f.besparelse_pct desc nulls last,
          f.titel asc,
          f.id asc
      ) as rn
    from filtreret f
    order by rn
    limit v_graense offset v_offset
  )
  select jsonb_build_object(
    'iAlt', (select count(*) from filtreret),
    'tilbud', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'butik', s.butik,
          'titel', s.titel,
          'beskrivelse', s.beskrivelse,
          'maerke', s.maerke,
          'kategori', s.kategori,
          'pris', s.pris,
          'foerPris', s.foer_pris,
          'besparelsePct', s.besparelse_pct,
          'maengde', s.maengde,
          'enhedspris', s.enhedspris,
          'enhed', s.enhed,
          'gyldigFra', s.gyldig_fra,
          'gyldigTil', s.gyldig_til,
          'billedeUrl', s.billede_url,
          'linkUrl', s.link_url,
          'godtTilbud', s.godt_tilbud
        )
        order by s.rn
      )
      from side s
    ), '[]'::jsonb)
  )
  into v_res;

  return v_res;
end;
$$;

-- Overblik: antal aktive tilbud pr. butik, seneste opdatering og Goma-status.
create function public.srv_oversigt(p_noegle text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_idag date := (now() at time zone 'Europe/Copenhagen')::date;
begin
  perform privat.kraev_noegle(p_noegle);

  return (
    with aktive as (
      select t.butik, t.godt_tilbud, t.hentet
      from privat.tilbud t
      where t.gyldig_til is null or t.gyldig_til >= v_idag
    )
    select jsonb_build_object(
      'butikker', coalesce((
        select jsonb_object_agg(x.butik, x.antal)
        from (select a.butik, count(*) as antal from aktive a group by a.butik) x
      ), '{}'::jsonb),
      'iAlt', (select count(*) from aktive),
      'gode', (select count(*) from aktive a where a.godt_tilbud),
      'opdateret', (select max(a.hentet) from aktive a),
      'goma', (select s.vaerdi from privat.tilstand s where s.navn = 'goma_status')
    )
  );
end;
$$;

-- Gem/opdater tilbud fra en synk. p_raekker er en JSON-liste med kolonnenavne som nøgler.
create function public.srv_gem_tilbud(p_noegle text, p_raekker jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_antal integer;
begin
  perform privat.kraev_noegle(p_noegle);

  if jsonb_typeof(p_raekker) is distinct from 'array' then
    raise exception 'p_raekker skal være en JSON-liste';
  end if;
  if jsonb_array_length(p_raekker) > 1000 then
    raise exception 'højst 1000 rækker pr. kald';
  end if;

  with ind as (
    select *
    from jsonb_to_recordset(p_raekker) as r(
      id text, butik text, titel text, beskrivelse text, maerke text, kategori text,
      pris numeric, foer_pris numeric, maengde text, enhedspris numeric, enhed text,
      gyldig_fra date, gyldig_til date, billede_url text, link_url text,
      godt_tilbud boolean, raa jsonb
    )
  ),
  skrevet as (
    insert into privat.tilbud as t (
      id, butik, titel, beskrivelse, maerke, kategori, pris, foer_pris, maengde, enhedspris, enhed,
      gyldig_fra, gyldig_til, billede_url, link_url, godt_tilbud, raa, hentet
    )
    select
      i.id, i.butik, i.titel, i.beskrivelse, i.maerke, i.kategori, i.pris, i.foer_pris, i.maengde,
      i.enhedspris, i.enhed, i.gyldig_fra, i.gyldig_til, i.billede_url, i.link_url,
      coalesce(i.godt_tilbud, false), i.raa, clock_timestamp()
    from ind i
    on conflict (id) do update set
      butik = excluded.butik,
      titel = excluded.titel,
      beskrivelse = excluded.beskrivelse,
      maerke = excluded.maerke,
      kategori = excluded.kategori,
      pris = excluded.pris,
      foer_pris = excluded.foer_pris,
      maengde = excluded.maengde,
      enhedspris = excluded.enhedspris,
      enhed = excluded.enhed,
      gyldig_fra = excluded.gyldig_fra,
      gyldig_til = excluded.gyldig_til,
      billede_url = excluded.billede_url,
      link_url = excluded.link_url,
      godt_tilbud = excluded.godt_tilbud,
      raa = excluded.raa,
      hentet = excluded.hentet
    returning 1
  )
  select count(*) into v_antal from skrevet;

  return v_antal;
end;
$$;

-- Ryd op efter en synk: fjern tilbud i de synkede butikker, som ikke blev set i denne kørsel,
-- og alt der udløb for mere end et døgn siden.
create function public.srv_ryd_tilbud(p_noegle text, p_butikker text[], p_foer timestamptz)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_idag date := (now() at time zone 'Europe/Copenhagen')::date;
  v_antal integer;
begin
  perform privat.kraev_noegle(p_noegle);

  with slettet as (
    delete from privat.tilbud t
    where (p_butikker is not null and t.butik = any (p_butikker) and t.hentet < p_foer)
       or t.gyldig_til < v_idag - 1
    returning 1
  )
  select count(*) into v_antal from slettet;

  return v_antal;
end;
$$;

create function public.srv_hent_tilstand(p_noegle text, p_navn text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform privat.kraev_noegle(p_noegle);
  return (select s.vaerdi from privat.tilstand s where s.navn = p_navn);
end;
$$;

-- p_vaerdi = null sletter.
create function public.srv_gem_tilstand(p_noegle text, p_navn text, p_vaerdi jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform privat.kraev_noegle(p_noegle);

  if p_vaerdi is null or jsonb_typeof(p_vaerdi) = 'null' then
    delete from privat.tilstand where navn = p_navn;
  else
    insert into privat.tilstand as s (navn, vaerdi, opdateret)
    values (p_navn, p_vaerdi, now())
    on conflict (navn) do update set vaerdi = excluded.vaerdi, opdateret = now();
  end if;
end;
$$;

-- Opret en opgave. Som standard kun hvis der ikke allerede ligger en åben af samme type.
create function public.srv_opret_opgave(
  p_noegle text,
  p_type text,
  p_input jsonb default '{}'::jsonb,
  p_kun_hvis_ingen_aaben boolean default true
)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform privat.kraev_noegle(p_noegle);

  if coalesce(p_kun_hvis_ingen_aaben, true) and exists (
    select 1 from privat.opgaver o
    where o.type = p_type
      and (o.status = 'ny' or (o.status = 'i_gang' and o.startet > now() - interval '10 minutes'))
  ) then
    return null;
  end if;

  insert into privat.opgaver (type, input)
  values (p_type, coalesce(p_input, '{}'::jsonb))
  returning id into v_id;

  return v_id;
end;
$$;

-- Tag den ældste åbne opgave (eller null). Opgaver der har hængt i 10 min. markeres som fejlet.
create function public.srv_tag_opgave(p_noegle text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_opgave privat.opgaver;
begin
  perform privat.kraev_noegle(p_noegle);

  update privat.opgaver o
     set status = 'fejl',
         afsluttet = now(),
         resultat = jsonb_build_object('fejl', 'opgaven hang i mere end 10 minutter')
   where o.status = 'i_gang' and o.startet < now() - interval '10 minutes';

  update privat.opgaver o
     set status = 'i_gang', startet = now()
   where o.id = (
     select n.id from privat.opgaver n
     where n.status = 'ny'
     order by n.id
     limit 1
     for update skip locked
   )
  returning o.* into v_opgave;

  if v_opgave.id is null then
    return null;
  end if;

  return jsonb_build_object('id', v_opgave.id, 'type', v_opgave.type, 'input', v_opgave.input);
end;
$$;

create function public.srv_afslut_opgave(p_noegle text, p_id bigint, p_ok boolean, p_resultat jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform privat.kraev_noegle(p_noegle);

  update privat.opgaver o
     set status = case when p_ok then 'faerdig' else 'fejl' end,
         resultat = p_resultat,
         afsluttet = now()
   where o.id = p_id and o.status = 'i_gang';

  -- Behold kun de seneste 200 afsluttede opgaver.
  delete from privat.opgaver o
   where o.status in ('faerdig', 'fejl')
     and o.id < (select coalesce(max(m.id), 0) - 200 from privat.opgaver m);
end;
$$;

-- Generel rate limit til følsomme handlinger (fx forsøg på opsætningsnøglen).
create function public.srv_takst(p_noegle text, p_spand text, p_vindue_sek integer, p_max integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform privat.kraev_noegle(p_noegle);
  return privat.inden_for_takst(
    p_spand,
    least(greatest(p_vindue_sek, 1), 86400),
    greatest(p_max, 1)
  );
end;
$$;

-- Kun serverens rolle (publishable key = anon) må kalde funktionerne – og kun med nøglen.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'srv\_%'
  loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end;
$$;
