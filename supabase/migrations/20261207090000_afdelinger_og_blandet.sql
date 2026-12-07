-- Dine Tilbud · v1.4
-- 1) Filter på afdeling (p_afdelinger).
-- 2) Sortering 'blandet' (standard): det bedste tilbud fra hver butik først, så næstbedste osv.
--    Uden den fylder én butiks største rabatter (fx vin) hele toppen af listen.
-- 3) Buen på forsiden viser det bedste tilbud i hver afdeling (før: i hver butik).

create function privat.tilbud_json(t privat.tilbud)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'butik', t.butik,
    'titel', t.titel,
    'beskrivelse', t.beskrivelse,
    'maerke', t.maerke,
    'kategori', t.kategori,
    'pris', t.pris,
    'foerPris', t.foer_pris,
    'besparelsePct', t.besparelse_pct,
    'maengde', t.maengde,
    'enhedspris', t.enhedspris,
    'enhed', t.enhed,
    'gyldigFra', t.gyldig_fra,
    'gyldigTil', t.gyldig_til,
    'billedeUrl', t.billede_url,
    'linkUrl', t.link_url,
    'godtTilbud', t.godt_tilbud
  )
$$;
revoke all on function privat.tilbud_json(privat.tilbud) from public, anon, authenticated;

drop function public.srv_soeg_tilbud(text, text[], text[], boolean, text, integer, integer, text);
drop function public.srv_bedst_pr_butik(text, text[], text);

create function public.srv_soeg_tilbud(
  p_noegle text,
  p_butikker text[] default null,
  p_soegeord text[] default null,
  p_kun_gode boolean default false,
  p_sortering text default 'blandet',
  p_graense integer default 60,
  p_offset integer default 0,
  p_spand text default null,
  p_afdelinger text[] default null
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
    select t.id, t.butik, t.pris, t.gyldig_til, t.besparelse_pct, t.titel
    from privat.tilbud t
    where (p_butikker is null or cardinality(p_butikker) = 0 or t.butik = any (p_butikker))
      and (p_afdelinger is null or cardinality(p_afdelinger) = 0 or t.kategori = any (p_afdelinger))
      and (not coalesce(p_kun_gode, false) or t.godt_tilbud)
      and (t.gyldig_til is null or t.gyldig_til >= v_idag)
      and (v_ord is null or t.soeg like any (v_ord))
  ),
  rangeret as (
    select
      f.*,
      row_number() over (partition by f.butik order by f.besparelse_pct desc nulls last, f.id) as butiksrang
    from filtreret f
  ),
  side as (
    select
      r.id,
      row_number() over (
        order by
          case when p_sortering = 'pris' then r.pris end asc nulls last,
          case when p_sortering = 'udloeber' then r.gyldig_til end asc nulls last,
          case when p_sortering = 'blandet' or p_sortering is null then r.butiksrang end asc nulls last,
          r.besparelse_pct desc nulls last,
          r.titel asc,
          r.id asc
      ) as rn
    from rangeret r
    order by rn
    limit v_graense offset v_offset
  )
  select jsonb_build_object(
    'iAlt', (select count(*) from filtreret),
    'tilbud', coalesce((
      select jsonb_agg(privat.tilbud_json(t) order by s.rn)
      from side s
      join privat.tilbud t on t.id = s.id
    ), '[]'::jsonb)
  )
  into v_res;

  return v_res;
end;
$$;

-- Det tilbud med størst rabat i hver afdeling, blandt de valgte butikker.
create function public.srv_bedst_pr_afdeling(
  p_noegle text,
  p_butikker text[] default null,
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
begin
  perform privat.kraev_noegle(p_noegle);

  if p_spand is not null and not privat.inden_for_takst('soeg:' || p_spand, 60, 90) then
    return jsonb_build_object('fejl', 'for_mange_kald');
  end if;

  return jsonb_build_object('tilbud', coalesce((
    select jsonb_agg(privat.tilbud_json(b) order by b.besparelse_pct desc, b.kategori)
    from (
      select distinct on (t.kategori) t.*
      from privat.tilbud t
      where (p_butikker is null or cardinality(p_butikker) = 0 or t.butik = any (p_butikker))
        and (t.gyldig_til is null or t.gyldig_til >= v_idag)
        and t.besparelse_pct is not null
        and t.kategori is not null
      order by t.kategori, t.besparelse_pct desc, t.id
    ) b
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.srv_soeg_tilbud(text, text[], text[], boolean, text, integer, integer, text, text[]) from public, authenticated;
grant execute on function public.srv_soeg_tilbud(text, text[], text[], boolean, text, integer, integer, text, text[]) to anon;
revoke all on function public.srv_bedst_pr_afdeling(text, text[], text) from public, authenticated;
grant execute on function public.srv_bedst_pr_afdeling(text, text[], text) to anon;

create index tilbud_kategori_idx on privat.tilbud (kategori);
