-- Bug Witness: load the current species into species_parameters as approved records.
-- GENERATED from data/species.json by tools/make-supabase-seed.ps1. Do not edit by hand.
-- Run 01_schema.sql first. Safe to run again: existing species are skipped.

insert into public.species_parameters (species, family, reproduction, reference, method, stages, status)
values
  ('Chrysomya megacephala', 'Calliphoridae', 'oviparous', 'Zhang et al., 2017', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 10.91, "K": 207.2}, {"stage": "First instar", "D0": 13.35, "K": 272}, {"stage": "Second instar", "D0": 12.68, "K": 332.8}, {"stage": "Third instar", "D0": 11.57, "K": 1077.6}, {"stage": "Pupa", "D0": 10.31, "K": 2007.2}]'::jsonb, 'approved'),
  ('Chrysomya rufifacies', 'Calliphoridae', 'oviparous', 'Hu et al., 2019', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 12.28, "K": 210.1}, {"stage": "First instar", "D0": 11.74, "K": 362.81}, {"stage": "Second instar", "D0": 12.7, "K": 371.22}, {"stage": "Third instar", "D0": 10.9, "K": 1296.89}, {"stage": "Pupa", "D0": 12.51, "K": 1516.41}]'::jsonb, 'approved'),
  ('Chrysomya pinguis', 'Calliphoridae', 'oviparous', 'Zhang et al., 2019', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 11.25, "K": 267.62}, {"stage": "First instar", "D0": 12.51, "K": 285.14}, {"stage": "Second instar", "D0": 12.46, "K": 315.15}, {"stage": "Third instar", "D0": 9.94, "K": 1357.2}, {"stage": "Pupa", "D0": 10.72, "K": 2043.4}]'::jsonb, 'approved'),
  ('Lucilia sericata', 'Calliphoridae', 'oviparous', 'Wang et al., 2020', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 10.05, "K": 230.6}, {"stage": "First instar", "D0": 11.47, "K": 306}, {"stage": "Second instar", "D0": 9.3, "K": 409.1}, {"stage": "Third instar", "D0": 9.27, "K": 1956.3}, {"stage": "Pupa", "D0": 9.75, "K": 2894.5}]'::jsonb, 'approved'),
  ('Hemipyrellia ligurriens', 'Calliphoridae', 'oviparous', 'Yang et al., 2015', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 10.1, "K": 236.8}, {"stage": "First instar", "D0": 11, "K": 233.2}, {"stage": "Second instar", "D0": 10.4, "K": 344.4}, {"stage": "Third instar", "D0": 8.01, "K": 1761.4}, {"stage": "Pupa", "D0": 9.3, "K": 2744.6}]'::jsonb, 'approved'),
  ('Aldrichina grahami', 'Calliphoridae', 'oviparous', 'Chen et al., 2019', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 3.77, "K": 433.2}, {"stage": "First instar", "D0": 4.99, "K": 458.6}, {"stage": "Second instar", "D0": 3.99, "K": 587.4}, {"stage": "Third instar", "D0": 3.21, "K": 2176.5}, {"stage": "Pupa", "D0": 4.54, "K": 3980.4}]'::jsonb, 'approved'),
  ('Phormia regina', 'Calliphoridae', 'oviparous', 'R. Zhang et al., 2024', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 11.72, "K": 248.8}, {"stage": "First instar", "D0": 12.36, "K": 426.1}, {"stage": "Second instar", "D0": 11.1, "K": 533.2}, {"stage": "Third instar", "D0": 8.33, "K": 1718.3}, {"stage": "Pupa", "D0": 10.06, "K": 2096.8}]'::jsonb, 'approved'),
  ('Sarcophaga peregrina', 'Sarcophagidae', 'larviparous', 'Shang et al., 2022', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "First instar", "D0": 9.27, "K": 380.3}, {"stage": "Second instar", "D0": 7.55, "K": 358.7}, {"stage": "Third instar", "D0": 8.22, "K": 1647.3}, {"stage": "Pupa", "D0": 10.37, "K": 3431.3}]'::jsonb, 'approved'),
  ('Sarcophaga dux', 'Sarcophagidae', 'larviparous', 'X. Zhang et al., 2020', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "First instar", "D0": 10.4, "K": 499.3}, {"stage": "Second instar", "D0": 11.11, "K": 314.4}, {"stage": "Third instar", "D0": 11.93, "K": 1021.2}, {"stage": "Pupa", "D0": 12.72, "K": 3633.4}]'::jsonb, 'approved'),
  ('Musca domestica', 'Muscidae', 'oviparous', 'Y. Wang et al., 2018', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 11.33, "K": 253.3}, {"stage": "First instar", "D0": 12.03, "K": 321.3}, {"stage": "Second instar", "D0": 11.6, "K": 390.7}, {"stage": "Third instar", "D0": 12.32, "K": 879.3}, {"stage": "Pupa", "D0": 12.8, "K": 1813.8}]'::jsonb, 'approved'),
  ('Synthesiomyia nudiseta', 'Muscidae', 'oviparous', 'Long et al., 2026', 'Ikemoto-Takai reduced major axis regression',
   '[{"stage": "Egg", "D0": 12.04, "K": 331.6}, {"stage": "First instar", "D0": 8.59, "K": 324.5}, {"stage": "Second instar", "D0": 13.72, "K": 253.8}, {"stage": "Third instar", "D0": 3.22, "K": 3641.7}, {"stage": "Pupa", "D0": 11.59, "K": 3544.3}]'::jsonb, 'approved')
on conflict (species, reference) do nothing;

-- Check: should list every species
select species, family, reproduction, reference, jsonb_array_length(stages) as stages, status
  from public.species_parameters order by family, species;
