-- Applied to prod on 2026-12-04 as "011_gear_sections" (renumbered to 013 to follow the integration branch).
-- The gear list has 3 categories (הגברה, תאורה, וידאו) with fixed sub-categories (lib/gearCats.js).
-- Each warehouse row gets its sub-category in `section`. The old `category` / `catalog_group`
-- stay as they are (catalog lookups, presets and the stage drawings still use them).
-- Rows left without a section are placed in code by sectionOf() (lib/gearCats.js).
alter table public.equipment
  add column if not exists section text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'equipment_section_check') then
    alter table public.equipment add constraint equipment_section_check check (section is null or section in (
      'sound.speakers','sound.amps','sound.consoles','sound.mics','sound.cables',
      'light.fixtures','light.control','light.structure','light.power','light.cables',
      'video.screens','video.sources','video.mixers','video.cables'
    ));
  end if;
end $$;

-- Place the warehouse as it is on 2026-12-04 (the sheet import + earlier rows).
update public.equipment set section = 'light.structure' where section is null and (category, name) in (
  ('במות, טראסים ותלייה', 'וונדאפ (WORK) 6 מ׳ · 220 קילו'),
  ('במות, טראסים ותלייה', 'חנוכיה לטראס'),
  ('במות, טראסים ותלייה', 'טראס מרובע 40 (2 מ׳)'),
  ('במות, טראסים ותלייה', 'טראס משולש 30 (2 מ׳)'),
  ('במות, טראסים ותלייה', 'ידיים לטראס 50 ס״מ'),
  ('במות, טראסים ותלייה', 'עמוד (ADLER) 4 מ׳ · 100 קילו'),
  ('במות, טראסים ותלייה', 'עמוד (BTS) 3 מ׳ · 80 קילו'),
  ('במות, טראסים ותלייה', 'עמוד (FENIX) 4 מ׳ · 110 קילו'),
  ('במות, טראסים ותלייה', 'עמוד (kupo) 3.8 מ׳'),
  ('במות, טראסים ותלייה', 'פלטת בסיס 60*60')
);
update public.equipment set section = 'sound.cables' where section is null and (category, name) in (
  ('במות, טראסים ותלייה', 'מתקן תלייה RCF/SK'),
  ('במות, טראסים ותלייה', 'סטנד לרמקול'),
  ('במות, טראסים ותלייה', 'סטנד רמקול'),
  ('חשמל וכבילה', 'כבל רשת לקופסאת במה/תאורה'),
  ('חשמל וכבילה', 'כבלי XLR (מטרים)10'),
  ('חשמל וכבילה', 'כבלים ומתאמים'),
  ('מיקסרים ושולחנות', 'DI'),
  ('מיקרופונים', 'סטנד מיקרופון'),
  ('מיקרופונים', 'ראוטאר לאינטרנט'),
  ('קשר והפקה', 'ארגז כלים'),
  ('רמקולים ומערכות', 'כבל XLR'),
  ('רמקולים ומערכות', 'סטנד מיקרופון')
);
update public.equipment set section = 'light.power' where section is null and (category, name) in (
  ('חשמל וכבילה', 'גנרטור'),
  ('חשמל וכבילה', 'רובוט חשמל גדול'),
  ('חשמל וכבילה', 'רובוט חשמל קטן'),
  ('רמקולים ומערכות', 'כבל חשמל 10 מטר')
);
update public.equipment set section = 'sound.speakers' where section is null and (category, name) in (
  ('מוניטורים', 'DAS M512A (מוניטור)'),
  ('סאבים', 'RCF Sub'),
  ('סאבים', 'TLA S18A'),
  ('רמקולים ומערכות', 'FBT X-Lite 12A'),
  ('רמקולים ומערכות', 'RCF 735'),
  ('רמקולים ומערכות', 'RCF 745'),
  ('רמקולים ומערכות', 'RCF 912'),
  ('רמקולים ומערכות', 'RCF ART 715-A MK5'),
  ('רמקולים ומערכות', 'RCF HDL 6'),
  ('רמקולים ומערכות', 'Soundking G208A')
);
update public.equipment set section = 'sound.mics' where section is null and (category, name) in (
  ('מוניטורים', 'Inear-shure'),
  ('מיקרופונים', 'AKG Drum set'),
  ('מיקרופונים', 'Mipro'),
  ('מיקרופונים', 'MIPRO מדונה'),
  ('מיקרופונים', 'Shure SM58'),
  ('מיקרופונים', 'SM57'),
  ('מיקרופונים', 'SM58 BLX24 (אלחוטי)'),
  ('מיקרופונים', 'SM58 SLX-D'),
  ('מיקרופונים', 'מדונה shure'),
  ('מיקרופונים', 'מיקרופון בום לנאום'),
  ('מיקרופונים', 'קונדנסר'),
  ('קשר והפקה', 'Synco קלירקום')
);
update public.equipment set section = 'sound.consoles' where section is null and (category, name) in (
  ('מיקסרים ושולחנות', 'Behringer WING Compact'),
  ('מיקסרים ושולחנות', 'Behringer X32'),
  ('מיקסרים ושולחנות', 'DDJ 800 קונטרולר'),
  ('מיקסרים ושולחנות', 'Mackie DL1608'),
  ('מיקסרים ושולחנות', 'Midas MR12'),
  ('מיקסרים ושולחנות', 'ברינגר קטן'),
  ('מיקסרים ושולחנות', 'מיקסר מאקי'),
  ('מיקרופונים', 'אייפד'),
  ('מיקרופונים', 'מחשב נייד'),
  ('מקורות ונגנים', 'IPAD'),
  ('מקורות ונגנים', 'מחשב נייד DJ'),
  ('מקורות ונגנים', 'מחשב נייד סאונד')
);
update public.equipment set section = 'video.screens' where section is null and (category, name) in (
  ('מסכי לד ווידאו', 'מסך תלייה + גשר'),
  ('מסכי לד ווידאו', 'מקרן')
);
update public.equipment set section = 'video.cables' where section is null and (category, name) in (
  ('מסכי לד ווידאו', 'סטנד למקרן')
);
update public.equipment set section = 'video.sources' where section is null and (category, name) in (
  ('מקורות ונגנים', 'מחשב נייד מסך לד')
);
update public.equipment set section = 'light.control' where section is null and (category, name) in (
  ('מקורות ונגנים', 'מחשב נייד תאורה'),
  ('תאורה', 'DMX ARTNET NODE'),
  ('תאורה', 'DMX Spliter'),
  ('תאורה', 'MA2 light'),
  ('תאורה', 'MA2 Wing'),
  ('תאורה', 'משדר מקלט DMX'),
  ('תאורה', 'ערכת DMX אלחוטית'),
  ('תאורה', 'פיקוד טיפש + אלחוטי'),
  ('תאורה', 'פיקוד טיפש גדול DMX')
);
update public.equipment set section = 'light.fixtures' where section is null and (category, name) in (
  ('תאורה', '4Light'),
  ('תאורה', 'Beam 295'),
  ('תאורה', 'PAR LED'),
  ('תאורה', 'PAR RGBW'),
  ('תאורה', 'PAR RGBW ZOOM'),
  ('תאורה', 'PAR W'),
  ('תאורה', 'Spot Pointe'),
  ('תאורה', 'Strip LED'),
  ('תאורה', 'Strobe 864'),
  ('תאורה', 'Strobe eco'),
  ('תאורה', 'Zoom 7X40'),
  ('תאורה', 'Zoom AURA'),
  ('תאורה', 'גרילנדה'),
  ('תאורה', 'מאוורר'),
  ('תאורה', 'מכונת ערפל'),
  ('תאורה', 'נוזל ערפל'),
  ('תאורה', 'פאר לד')
);
