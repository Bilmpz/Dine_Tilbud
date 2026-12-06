-- Dine Tilbud · v1.1
-- 1) noegleord: de søgeord, Goma fandt tilbuddet på (så "kaffe" også finder varer uden ordet i navnet).
-- 2) Afdelingen (kategori) bevares, når et tilbud senere hentes igen via en søgning.

alter table privat.tilbud
  add column noegleord text check (noegleord is null or char_length(noegleord) <= 600);

drop index privat.tilbud_soeg_trgm_idx;
alter table privat.tilbud drop column soeg;
alter table privat.tilbud add column soeg text generated always as (
  lower(
    titel || ' ' || coalesce(maerke, '') || ' ' || coalesce(kategori, '') || ' ' ||
    coalesce(beskrivelse, '') || ' ' || coalesce(noegleord, '')
  )
) stored;
create index tilbud_soeg_trgm_idx on privat.tilbud using gin (soeg extensions.gin_trgm_ops);

create or replace function public.srv_gem_tilbud(p_noegle text, p_raekker jsonb)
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
      godt_tilbud boolean, noegleord text, raa jsonb
    )
  ),
  skrevet as (
    insert into privat.tilbud as t (
      id, butik, titel, beskrivelse, maerke, kategori, pris, foer_pris, maengde, enhedspris, enhed,
      gyldig_fra, gyldig_til, billede_url, link_url, godt_tilbud, noegleord, raa, hentet
    )
    select
      i.id, i.butik, i.titel, i.beskrivelse, i.maerke, i.kategori, i.pris, i.foer_pris, i.maengde,
      i.enhedspris, i.enhed, i.gyldig_fra, i.gyldig_til, i.billede_url, i.link_url,
      coalesce(i.godt_tilbud, false), left(lower(i.noegleord), 600), i.raa, clock_timestamp()
    from ind i
    on conflict (id) do update set
      butik = excluded.butik,
      titel = excluded.titel,
      beskrivelse = excluded.beskrivelse,
      maerke = excluded.maerke,
      kategori = coalesce(excluded.kategori, t.kategori),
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
      noegleord = case
        when excluded.noegleord is null then t.noegleord
        when t.noegleord is null then excluded.noegleord
        when position(excluded.noegleord in t.noegleord) > 0 then t.noegleord
        else left(t.noegleord || ' ' || excluded.noegleord, 600)
      end,
      raa = excluded.raa,
      hentet = excluded.hentet
    returning 1
  )
  select count(*) into v_antal from skrevet;

  return v_antal;
end;
$$;
