# Bug Witness

Bug Witness is an open source web app that estimates the minimum post mortem
interval (PMImin) from fly larvae using thermal summation (accumulated degree hours).

All calculations and the PDF report run in your browser. Case details are never
sent to or stored on any server. Only the coordinates and dates are sent to
[Open Meteo](https://open-meteo.com/) to retrieve temperatures.

## Using the app

Open `index.html` in a web browser (double clicking the file works), or use the
hosted version. An internet connection is needed for the map, the charts and the
temperature data.

You enter:

1. **Location**: decimal coordinates, a place search, or a click on the map
2. **Discovery date and time** (local time at the site)
3. **Species** and the **most advanced developmental stage found**
   (several species can be entered at once)
4. **Site temperature records** (optional): an hourly CSV file for the period
   before discovery, for example thermostat or building logs

The app shows the PMImin range in hours and days, the colonisation window, a
temperature chart, an accumulated degree hours chart, the temperature source for
each period and the developmental parameters used. A PDF report can be downloaded.

## How the calculation works

* Hourly 2 m air temperature comes from the Open Meteo historical archive:
  ERA5 Land, with ERA5 used for any hour where ERA5 Land has no value. Data are
  requested in the local time zone of the site. Uploaded site records replace the
  reanalysis temperatures for the hours they cover.
* Each hour contributes max(T minus D0, 0) degree hours, using the developmental
  threshold D0 of the stage that hour is assigned to. Stage specific D0 and K
  (thermal constant, in degree hours) are Ikemoto Takai parameters from the
  published literature (see `data/species.json`).
* For an observed stage n, two backward passes run from discovery, one hour at a
  time:
  * **Shortest PMImin**: accumulate stage n minus 1 until its K is reached, then
    the stage before it, and so on down to the first stage (egg, or first instar
    for larviparous species). If n is the first stage, the shortest PMImin is 0.
  * **Longest PMImin**: the same, but starting with a full stage n.
* When a stage's K is reached part way through an hour, the rest of that hour is
  assigned to the earlier stage with its own D0.
* With several species, the estimate is based on the species whose longest pass
  reaches furthest back (earliest colonisation). Results for all species are shown.

**Notes shown with every result:** the range reflects only the unknown position
within the observed stage; it excludes uncertainty in the developmental
parameters, temperature error and the pre colonisation interval; colonisation is
assumed to occur at or shortly after death.

## Site temperature CSV format

Two columns: date and time in local site time (`YYYY-MM-DD HH:MM` or
`DD/MM/YYYY HH:MM`), and temperature in °C. A header row is allowed. Several
readings within one hour are averaged. A template can be downloaded in the app.

## Species data

Developmental parameters are kept in `data/species.json`. The app reads them from
`js/species-data.js`, which is generated from the JSON file so that the app works
when opened directly from disk. After editing `data/species.json`, run
`tools/update-species-data.ps1` (right click, then Run with PowerShell) to
regenerate `js/species-data.js`.

## Species database (Supabase)

Approved parameters are read from the Supabase table `species_parameters`. If the
database cannot be reached, the app uses the built in list in `js/species-data.js`
and says so in the results and the PDF report.

* `submit.html`: anyone can propose a new parameter set. It is saved in the table
  `submissions` as pending.
* `review.html`: reviewers log in (Supabase Auth) to approve or reject
  submissions. Approving adds the parameters to `species_parameters`.
* Row Level Security: the public can read approved species and add submissions
  only. Only reviewers can read and change submissions.

Setup, in the Supabase SQL editor:

1. Run `supabase/01_schema.sql` (tables, security rules, approve and reject actions).
2. Run `supabase/02_seed_species.sql` (loads the species from `data/species.json`
   as approved records). Regenerate it with `tools/make-supabase-seed.ps1`.
3. Create each reviewer under Authentication, Users, then run
   `supabase/03_add_reviewer.sql` with their email.

Only the project URL and the publishable key are in the code (`js/config.js`).
Never add the secret or service_role key.

## Project structure

```
index.html                 the app page
submit.html                species data submission form
review.html                reviewer page
js/config.js               Supabase URL and publishable key
js/db.js                   species database connection with fallback
js/submit.js, js/review.js submission and review pages
supabase/*.sql             database setup to paste into the Supabase SQL editor
css/style.css              styles
js/calc.js                 PMImin calculation (backward thermal summation)
js/temperature.js          Open Meteo retrieval and site CSV reading
js/report.js               PDF report
js/app.js                  user interface
js/species-data.js         generated from data/species.json
data/species.json          species developmental parameters with references
tools/update-species-data.ps1
```

The app is plain HTML, CSS and JavaScript with no build step. Leaflet, Chart.js,
jsPDF and jsPDF AutoTable are loaded from a CDN.

## Data and acknowledgements

* Temperature data: Open Meteo historical weather API, based on ERA5 Land and
  ERA5 reanalysis from the Copernicus Climate Change Service (C3S).
* Place search: Open Meteo geocoding API.
* Map tiles: © OpenStreetMap contributors. Satellite imagery: © Esri, Maxar,
  Earthstar Geographics, and the GIS User Community (Esri World Imagery).

## Citation

If you use Bug Witness, please cite it using the information in
[`CITATION.cff`](CITATION.cff).

## Authors

Deshaka Jayakody, Nayana Gunathilaka and Nirmala Perera, University of Kelaniya, Sri Lanka.

## Licence

Released under the [MIT Licence](LICENSE).
