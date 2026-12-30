-- Climat habituel par destination (moyennes mensuelles sur 10 ans, NASA POWER).
-- Une ligne par DESTINATION. Alimentee par scripts/generate-destination-climate.mjs
-- (coordonnees : OurAirports, domaine public). La prevision a court terme
-- (MET Norway) n'est pas stockee ici : elle est lue en direct avec cache.
-- `months` : tableau de 12 objets { tmax, tmin, rain_days, rain_mm, cloud_pct }
-- (janvier = index 0). Apres creation, relancer scripts/sql/rls-lockdown.sql.

CREATE TABLE IF NOT EXISTS destination_climate (
  slug text PRIMARY KEY,
  id text GENERATED ALWAYS AS (slug) STORED, -- alias : le code generique attend un `id`
  city text NOT NULL,
  iata text,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  months jsonb NOT NULL,
  period text NOT NULL,                      -- ex. "2014-2023"
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Ajout : provenance ("NOAA" = station mesuree, "NASA" = grille). 
alter table destination_climate add column if not exists source text;
