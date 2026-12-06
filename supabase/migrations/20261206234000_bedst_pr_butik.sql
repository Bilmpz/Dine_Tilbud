-- Dine Tilbud · v1.2
-- 1) srv_bedst_pr_butik: det tilbud med størst rabat i hver valgt butik (til buen på forsiden).
-- 2) srv_oversigt: også antal gode tilbud pr. butik, så tallene på knapperne passer til de valgte butikker.

create function public.srv_bedst_pr_butik(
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
    select jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'butik', b.butik,
        'titel', b.titel,
        'beskrivelse', b.beskrivelse,
        'maerke', b.maerke,
        'kategori', b.kategori,
        'pris', b.pris,
        'foerPris', b.foer_pris,
        'besparelsePct', b.besparelse_pct,
        'maengde', b.maengde,
        'enhedspris', b.enhedspris,
        'enhed', b.enhed,
        'gyldigFra', b.gyldig_fra,
        'gyldigTil', b.gyldig_til,
        'billedeUrl', b.billede_url,
        'linkUrl', b.link_url,
        'godtTilbud', b.godt_tilbud
      )
      order by b.besparelse_pct desc, b.butik
    )
    from (
      select distinct on (t.butik) t.*
      from privat.tilbud t
      where (p_butikker is null or cardinality(p_butikker) = 0 or t.butik = any (p_butikker))
        and (t.gyldig_til is null or t.gyldig_til >= v_idag)
        and t.besparelse_pct is not null
      order by t.butik, t.besparelse_pct desc, t.id
    ) b
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.srv_bedst_pr_butik(text, text[], text) from public, authenticated;
grant execute on function public.srv_bedst_pr_butik(text, text[], text) to anon;

create or replace function public.srv_oversigt(p_noegle text)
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
    ),
    pr_butik as (
      select a.butik, count(*) as antal, count(*) filter (where a.godt_tilbud) as gode
      from aktive a
      group by a.butik
    )
    select jsonb_build_object(
      'butikker', coalesce((select jsonb_object_agg(p.butik, p.antal) from pr_butik p), '{}'::jsonb),
      'godeButikker', coalesce((select jsonb_object_agg(p.butik, p.gode) from pr_butik p), '{}'::jsonb),
      'iAlt', (select count(*) from aktive),
      'gode', (select count(*) from aktive a where a.godt_tilbud),
      'opdateret', (select max(a.hentet) from aktive a),
      'goma', (select s.vaerdi from privat.tilstand s where s.navn = 'goma_status')
    )
  );
end;
$$;

-- "Gode tilbud" er fra nu af mindst halv pris (før: 30 %).
update privat.tilbud set godt_tilbud = coalesce(besparelse_pct >= 50, false);
