// Bug Witness: user interface. Everything runs in the browser.
(function () {
  'use strict';

  var APP_NAME = 'Bug Witness';
  var APP_VERSION = '0.2.0';
  var MAX_DAYS_BACK = 1095; // stop extending the temperature record after about three years
  var GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var DATA = window.BW_SPECIES_DATA;
  var T = window.BWTemp;
  var C = window.BWCalc;

  var $ = function (id) { return document.getElementById(id); };
  var state = { site: null, placeName: '', map: null, marker: null, charts: {} };

  document.getElementById('app-version').textContent = 'Version ' + APP_VERSION;

  // ---------------------------------------------------------------- helpers
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d, withYear) {
    var s = d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
    if (withYear !== false) s += ' ' + d.getUTCFullYear();
    return s + ', ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }
  function fmtH(h) { return h.toFixed(1); }
  function fmtD(h) { return (h / 24).toFixed(2); }
  function lower(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  // Position (in hour index units) to a wall clock date at the site.
  function posToDate(series, pos) {
    var i = Math.floor(pos + 1e-9);
    i = Math.max(0, Math.min(series.length - 1, i));
    var d = T.keyToDate(series[i].key);
    var mins = Math.round((pos - i) * 60);
    return new Date(d.getTime() + mins * 60000);
  }

  function setStatus(msg, kind) {
    var el = $('status');
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.innerHTML = msg;
  }

  // ---------------------------------------------------------------- map
  function initMap() {
    if (typeof L === 'undefined') {
      $('map').innerHTML = '<p class="hint" style="padding:12px">The map could not be loaded. Check your internet connection. You can still type coordinates or search for a place.</p>';
      return;
    }
    state.map = L.map('map', { worldCopyJump: true }).setView([15, 20], 2);
    // Base maps: both free worldwide, no API key needed.
    var streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    });
    var satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri. Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    });
    // OpenStreetMap blocks pages opened directly from disk (no referrer is sent),
    // so start on Satellite in that case. On the website, start on the street map.
    (location.protocol === 'file:' ? satellite : streets).addTo(state.map);
    L.control.layers({ 'Map': streets, 'Satellite': satellite }, null, { collapsed: false }).addTo(state.map);
    state.map.on('click', function (e) {
      var ll = e.latlng.wrap();
      setLocation(ll.lat, ll.lng, '', false);
    });
  }

  function setLocation(lat, lon, name, zoom) {
    $('lat').value = lat.toFixed(4);
    $('lon').value = lon.toFixed(4);
    state.placeName = name || '';
    $('place-label').textContent = name ? 'Selected: ' + name : '';
    updateMarker(zoom);
  }

  function updateMarker(zoom) {
    if (!state.map) return;
    var lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
    if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
    if (!state.marker) state.marker = L.marker([lat, lon]).addTo(state.map);
    else state.marker.setLatLng([lat, lon]);
    if (zoom) state.map.setView([lat, lon], 11);
  }

  ['lat', 'lon'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      state.placeName = ''; $('place-label').textContent = '';
      updateMarker(true);
    });
  });

  // ---------------------------------------------------------------- place search
  (function initSearch() {
    var input = $('place-search'), list = $('place-results');
    var timer = null, items = [], active = -1, seq = 0;

    function close() { list.hidden = true; list.innerHTML = ''; active = -1; }
    function choose(i) {
      var r = items[i]; if (!r) return;
      var name = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
      input.value = name;
      setLocation(r.latitude, r.longitude, name, true);
      close();
    }
    function render() {
      list.innerHTML = items.map(function (r, i) {
        var sub = [r.admin2, r.admin1, r.country].filter(Boolean).join(', ');
        return '<li role="option" data-i="' + i + '" aria-selected="' + (i === active) + '">' +
          esc(r.name) + '<small>' + esc(sub) + '</small></li>';
      }).join('');
      list.hidden = items.length === 0;
    }
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var q = input.value.trim();
      if (q.length < 2) { close(); return; }
      timer = setTimeout(function () {
        var my = ++seq;
        fetch(GEOCODE_URL + '?name=' + encodeURIComponent(q) + '&count=8&language=en&format=json')
          .then(function (r) { return r.json(); })
          .then(function (body) {
            if (my !== seq) return;
            items = body.results || []; active = -1; render();
            if (!items.length) { list.innerHTML = '<li aria-disabled="true">No places found</li>'; list.hidden = false; }
          })
          .catch(function () { if (my === seq) close(); });
      }, 300);
    });
    input.addEventListener('keydown', function (e) {
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown') { active = Math.min(items.length - 1, active + 1); render(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); render(); e.preventDefault(); }
      else if (e.key === 'Enter') { choose(active < 0 ? 0 : active); e.preventDefault(); }
      else if (e.key === 'Escape') { close(); }
    });
    list.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-i]');
      if (li) { e.preventDefault(); choose(+li.getAttribute('data-i')); }
    });
    input.addEventListener('blur', function () { setTimeout(close, 150); });
  })();

  // ---------------------------------------------------------------- species rows
  function speciesOptions() {
    var fams = {};
    DATA.species.forEach(function (sp, i) { (fams[sp.family] = fams[sp.family] || []).push(i); });
    var html = '<option value="">Choose species</option>';
    Object.keys(fams).forEach(function (f) {
      html += '<optgroup label="' + esc(f) + '">';
      fams[f].forEach(function (i) {
        var sp = DATA.species[i];
        // When a species has more than one approved parameter set, show the reference too.
        var dup = DATA.species.filter(function (s) { return s.species === sp.species; }).length > 1;
        html += '<option value="' + i + '"' + (dup ? ' data-dup="1"' : '') + '>' + esc(sp.species + (dup ? ' (' + sp.reference + ')' : '')) + '</option>';
      });
      html += '</optgroup>';
    });
    return html;
  }

  var rowCount = 0;
  function addSpeciesRow() {
    rowCount++;
    var row = document.createElement('div');
    row.className = 'species-row';
    row.innerHTML =
      '<div><label for="sp-' + rowCount + '">Species</label><select id="sp-' + rowCount + '" class="sp-select">' + speciesOptions() + '</select></div>' +
      '<div><label for="st-' + rowCount + '">Most advanced stage found</label><select id="st-' + rowCount + '" class="st-select" disabled><option value="">Choose species first</option></select></div>' +
      '<div><button type="button" class="btn btn-remove">Remove</button></div>';
    var spSel = row.querySelector('.sp-select'), stSel = row.querySelector('.st-select');
    spSel.addEventListener('change', function () {
      var sp = DATA.species[spSel.value];
      if (!sp) {
        stSel.innerHTML = '<option value="">Choose species first</option>'; stSel.disabled = true;
        return;
      }
      stSel.disabled = false;
      stSel.innerHTML = '<option value="">Choose stage</option>' + sp.stages.map(function (st, i) {
        return '<option value="' + i + '">' + esc(st.stage) + '</option>';
      }).join('');
    });
    row.querySelector('.btn-remove').addEventListener('click', function () {
      row.remove(); refreshRemoveButtons();
    });
    $('species-rows').appendChild(row);
    // Show the species list with italic scientific names (family headings stay upright).
    if (window.BWPicker) {
      window.BWPicker.attach(spSel, function (o) {
        var sp = DATA.species[o.value];
        if (!sp) return esc(o.text);
        return '<em>' + esc(sp.species) + '</em>' + (o.getAttribute('data-dup') ? ' (' + esc(sp.reference) + ')' : '');
      });
    }
    refreshRemoveButtons();
  }
  function refreshRemoveButtons() {
    var rows = document.querySelectorAll('.species-row');
    rows.forEach(function (r) { r.querySelector('.btn-remove').hidden = rows.length < 2; });
  }
  $('add-species').addEventListener('click', addSpeciesRow);

  // ---------------------------------------------------------------- site CSV
  $('site-csv').addEventListener('change', function () {
    var f = this.files && this.files[0];
    state.site = null; $('csv-summary').textContent = '';
    $('clear-csv').hidden = !f;
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed = T.parseSiteCsv(String(reader.result));
      if (!parsed.hours) {
        $('csv-summary').innerHTML = '<span style="color:var(--error)">No readable temperature values were found in this file. Check the format described above.</span>';
        return;
      }
      state.site = parsed;
      state.siteName = f.name;
      var msg ='Read ' + parsed.hours + ' hourly values (' + parsed.readings + ' readings) from ' +
        fmtDate(T.keyToDate(parsed.first)) + ' to ' + fmtDate(T.keyToDate(parsed.last)) + '.';
      if (parsed.problems.length) {
        msg += ' Lines that could not be read and were skipped: ' + parsed.problems.slice(0, 15).join(', ') +
          (parsed.problems.length > 15 ? ' and ' + (parsed.problems.length - 15) + ' more' : '') + '.';
      }
      $('csv-summary').textContent = msg;
    };
    reader.readAsText(f);
  });
  $('clear-csv').addEventListener('click', function () {
    $('site-csv').value = ''; state.site = null; $('csv-summary').textContent = ''; this.hidden = true;
  });
  $('csv-template').addEventListener('click', function () {
    var text = 'datetime,temperature_C\n2026-01-01 00:00,26.5\n2026-01-01 01:00,26.1\n2026-01-01 02:00,25.8\n';
    var blob = new Blob([text], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bug-witness-site-temperature-template.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // ---------------------------------------------------------------- input reading
  function readInputs() {
    var errors = [];
    var lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
    if (isNaN(lat) || isNaN(lon)) errors.push('Choose a location: search for a place, click on the map or type coordinates.');
    else if (Math.abs(lat) > 90 || Math.abs(lon) > 180) errors.push('Latitude must be between −90 and 90, and longitude between −180 and 180.');

    var hh = $('disc-hour').value, mm = readMinute();
    var dStr = $('disc-date').value, tStr = (hh && mm) ? hh + ':' + mm : '';
    var disc = null;
    if (mm === null) { showMinuteError(true); errors.push(MINUTE_ERROR); }
    else if (!dStr || !tStr) errors.push('Enter the discovery date and time.');
    else {
      var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dStr), tm = /^(\d{2}):(\d{2})/.exec(tStr);
      if (!dm || !tm) errors.push('The discovery date or time is not valid.');
      else {
        disc = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]));
        var now = new Date();
        var todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
        if (Date.UTC(+dm[1], +dm[2] - 1, +dm[3]) > todayUtc) errors.push('The discovery date is in the future.');
        if (+dm[1] < 1951) errors.push('Temperature data are available from 1950 onwards only.');
      }
    }

    var entries = [];
    var rows = document.querySelectorAll('.species-row');
    rows.forEach(function (r, i) {
      var sp = r.querySelector('.sp-select').value, st = r.querySelector('.st-select').value;
      if (sp === '' && st === '' && rows.length > 1) return; // ignore empty extra rows
      if (sp === '') errors.push('Choose a species in row ' + (i + 1) + '.');
      else if (st === '') errors.push('Choose the most advanced stage found in row ' + (i + 1) + '.');
      else entries.push({ species: DATA.species[+sp], observedStage: +st });
    });
    if (!entries.length && !errors.length) errors.push('Add at least one species.');

    return { errors: errors, lat: lat, lon: lon, disc: disc, entries: entries };
  }

  // ---------------------------------------------------------------- run
  $('case-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = readInputs();
    if (inp.errors.length) {
      setStatus('<strong>Please check the inputs:</strong><ul>' + inp.errors.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>', 'error');
      return;
    }
    $('results').hidden = true;
    $('run-btn').disabled = true;
    run(inp).catch(function (err) {
      var msg = err && err.userMessage ? err.userMessage :
        'Could not retrieve temperatures from Open Meteo. Check your internet connection and try again.';
      setStatus(esc(msg), 'error');
      if (window.console) console.error(err);
    }).then(function () { $('run-btn').disabled = false; });
  });

  function userError(msg) { var e = new Error(msg); e.userMessage = msg; return e; }

  function run(inp) {
    var days = 7;
    inp.entries.forEach(function (en) { days = Math.max(days, C.estimateDaysNeeded(en.species, en.observedStage)); });
    days = Math.min(days, MAX_DAYS_BACK);
    var discKey = T.dateToKey(inp.disc);
    var discFrac = inp.disc.getUTCMinutes() / 60;
    var endDay = T.dateToDay(inp.disc);

    function attempt() {
      var startDate = T.addDays(inp.disc, -days);
      setStatus('Retrieving hourly temperatures from Open Meteo for ' + startDate.getUTCDate() + ' ' + MONTHS[startDate.getUTCMonth()] + ' ' + startDate.getUTCFullYear() +
        ' to ' + inp.disc.getUTCDate() + ' ' + MONTHS[inp.disc.getUTCMonth()] + ' ' + inp.disc.getUTCFullYear() + ' (' + days + ' days)…', 'busy');

      return T.fetchArchive(inp.lat, inp.lon, T.dateToDay(startDate), endDay).catch(function (err) {
        if (err.apiReason) {
          if (/end_date/.test(err.apiReason) && /out of allowed range/.test(err.apiReason)) {
            throw userError('Temperature data for the discovery date are not yet available from Open Meteo. Reanalysis data are released with a delay of about five days. Please try again later, or upload site temperature records.');
          }
          throw userError('Open Meteo could not provide temperatures for this request. Please check the location and dates.');
        }
        throw err;
      }).then(function (archive) {
        var series = T.buildSeries(archive, state.site ? state.site.map : null);
        var discIndex = -1;
        for (var i = 0; i < series.length; i++) if (series[i].key === discKey) { discIndex = i; break; }
        if (discIndex < 0) throw userError('The discovery time does not exist in the local time of the site (for example a clock change hour). Please check the time.');

        // Release delay: the hour just before discovery must have a temperature.
        var firstUsed = discFrac > 0 ? discIndex : discIndex - 1;
        if (firstUsed >= 0 && series[firstUsed].T === null) {
          var j = firstUsed;
          while (j >= 0 && series[j].T === null) j--;
          var latest = j >= 0 ? ' The latest available hour for this site is ' + fmtDate(T.keyToDate(series[j].key)) + '.' : '';
          throw userError('Temperature data are not yet available for the hours just before discovery. Open Meteo reanalysis data are released with a delay of about five days.' +
            latest + ' Please try again later, or upload site temperature records that cover the missing hours.');
        }

        var results = inp.entries.map(function (en) {
          return C.estimateSpecies(series, discIndex, discFrac, en.species, en.observedStage);
        });

        var gap = null, needMore = false;
        results.forEach(function (r) {
          [r.shortest, r.longest].forEach(function (p) {
            if (!p.complete && p.reason === 'gap' && gap === null) gap = p.gapIndex;
            if (!p.complete && p.reason === 'start') needMore = true;
          });
        });
        if (gap !== null) {
          throw userError('Temperature data are missing for ' + fmtDate(T.keyToDate(series[gap].key)) + ' at this site, so the calculation cannot continue. Upload site temperature records that cover this time.');
        }
        if (needMore) {
          if (days >= MAX_DAYS_BACK) {
            throw userError('Development could not be completed within ' + MAX_DAYS_BACK + ' days of temperatures before discovery. Temperatures at this site are too low for the developmental parameters of the selected species.');
          }
          days = Math.min(days * 2, MAX_DAYS_BACK);
          return attempt();
        }

        setStatus('');
        render(inp, archive, series, discIndex, discFrac, results);
      });
    }
    return attempt();
  }

  // ---------------------------------------------------------------- results
  function render(inp, archive, series, discIndex, discFrac, results) {
    var discPos = discIndex + discFrac;
    var pi = C.pickPrimary(results);
    var p = results[pi];
    var earliestIndex = discIndex;
    results.forEach(function (r) { earliestIndex = Math.min(earliestIndex, r.longest.earliestIndex); });

    var stageName = function (r) { return lower(r.species.stages[r.observedStage].stage); };
    var winStart = function (r) { return posToDate(series, discPos - r.longest.hours); };
    var winEnd = function (r) { return posToDate(series, discPos - r.shortest.hours); };

    $('res-basis').innerHTML = results.length > 1
      ? 'Based on <em>' + esc(p.species.species) + '</em> (' + esc(stageName(p)) + '), the species whose development indicates the earliest colonisation.'
      : 'Based on <em>' + esc(p.species.species) + '</em>, most advanced stage found: ' + esc(stageName(p)) + '.';
    $('res-hours').textContent = fmtH(p.shortest.hours) + ' to ' + fmtH(p.longest.hours) + ' hours';
    $('res-days').textContent = fmtD(p.shortest.hours) + ' to ' + fmtD(p.longest.hours) + ' days';
    $('res-window').textContent = 'Between ' + fmtDate(winStart(p)) + ' and ' + fmtDate(winEnd(p));
    $('res-tz').textContent = 'Local time at the site (' + archive.timezone + ', ' + archive.timezoneAbbr + '). Discovery: ' + fmtDate(inp.disc) + '.';

    // All species
    var rows = results.map(function (r, i) {
      return '<tr class="' + (i === pi ? 'primary' : '') + '"><td><em>' + esc(r.species.species) + '</em>' + (i === pi && results.length > 1 ? '<span class="badge">Basis</span>' : '') + '</td>' +
        '<td>' + esc(r.species.stages[r.observedStage].stage) + '</td>' +
        '<td class="num">' + fmtH(r.shortest.hours) + ' to ' + fmtH(r.longest.hours) + '</td>' +
        '<td class="num">' + fmtD(r.shortest.hours) + ' to ' + fmtD(r.longest.hours) + '</td>' +
        '<td>' + fmtDate(winStart(r)) + ' to ' + fmtDate(winEnd(r)) + '</td></tr>';
    }).join('');
    $('tbl-species').innerHTML = '<thead><tr><th>Species</th><th>Stage found</th><th class="num">PMImin (hours)</th><th class="num">PMImin (days)</th><th>Colonisation window</th></tr></thead><tbody>' + rows + '</tbody>';

    // Temperature sources
    var periods = T.sourcePeriods(series, earliestIndex, discFrac > 0 ? discIndex : discIndex - 1);
    $('tbl-sources').innerHTML = '<thead><tr><th>From</th><th>To</th><th class="num">Hours</th><th>Source</th></tr></thead><tbody>' +
      periods.map(function (pr) {
        var from = T.keyToDate(series[pr.fromIndex].key);
        var to = pr.toIndex >= discIndex ? inp.disc : posToDate(series, pr.toIndex + 1);
        return '<tr><td>' + fmtDate(from) + '</td><td>' + fmtDate(to) + '</td><td class="num">' + pr.count + '</td><td>' + esc(T.SOURCES[pr.source] || 'Missing') + '</td></tr>';
      }).join('') + '</tbody>';

    $('results').hidden = false; // must be visible before the charts are drawn, so they get a size
    renderCharts(series, discIndex, discFrac, earliestIndex, p);
    renderParams(results);

    // Plain text content for the PDF report (built in the browser only).
    state.report = {
      appName: APP_NAME,
      version: APP_VERSION,
      inputs: [
        ['Location', state.placeName || 'Coordinates entered or chosen on the map'],
        ['Coordinates', inp.lat.toFixed(4) + ', ' + inp.lon.toFixed(4) + ' (decimal degrees)'],
        ['Reanalysis grid point', archive.gridLat.toFixed(3) + ', ' + archive.gridLon.toFixed(3) + ', elevation ' + Math.round(archive.elevation) + ' m'],
        ['Time zone', archive.timezone + ' (' + archive.timezoneAbbr + ')'],
        ['Discovery', fmtDate(inp.disc) + ' (local time at the site)']
      ].concat(
        // One "Species" row (printed in italics in the PDF) and one "Most advanced stage" row per species.
        results.reduce(function (rows, r, k) {
          var n = results.length > 1 ? ' ' + (k + 1) : '';
          return rows.concat([
            ['Species' + n, r.species.species, { italic: true }],
            ['Most advanced stage' + n, r.species.stages[r.observedStage].stage]
          ]);
        }, [])
      ).concat([
        ['Site temperature records', state.site
          ? (state.siteName || 'Uploaded file') + ', ' + state.site.hours + ' hourly values from ' +
            fmtDate(T.keyToDate(state.site.first)) + ' to ' + fmtDate(T.keyToDate(state.site.last))
          : 'None uploaded'],
        ['Species parameter source', state.paramSource === 'online'
          ? 'Bug Witness species database (approved records)'
          : 'List built into the app (online species database not reached)']
      ]),
      result: {
        basis: results.length > 1
          ? [{ t: 'Based on ' }, { t: p.species.species, i: true },
             { t: ' (' + stageName(p) + '), the species whose development indicates the earliest colonisation.' }]
          : [{ t: 'Based on ' }, { t: p.species.species, i: true },
             { t: ', most advanced stage found: ' + stageName(p) + '.' }],
        hours: $('res-hours').textContent,
        days: $('res-days').textContent,
        window: $('res-window').textContent,
        tz: 'Local time at the site (' + archive.timezone + ', ' + archive.timezoneAbbr + ')'
      },
      basisRow: results.length > 1 ? pi : -1, // printed in bold in the PDF table
      speciesRows: results.map(function (r) {
        return [r.species.species,
          r.species.stages[r.observedStage].stage,
          fmtH(r.shortest.hours) + ' to ' + fmtH(r.longest.hours),
          fmtD(r.shortest.hours) + ' to ' + fmtD(r.longest.hours),
          fmtDate(winStart(r)) + ' to ' + fmtDate(winEnd(r))];
      }),
      sources: periods.map(function (pr) {
        var from = T.keyToDate(series[pr.fromIndex].key);
        var to = pr.toIndex >= discIndex ? inp.disc : posToDate(series, pr.toIndex + 1);
        return [fmtDate(from), fmtDate(to), String(pr.count), T.SOURCES[pr.source] || 'Missing'];
      }),
      paramSource: sourceText(),
      params: paramsForReport(results),
      adhCaption: state.adhCaption,
      notes: Array.prototype.map.call(document.querySelectorAll('.notes li'), function (li) { return li.textContent; })
    };

    $('results').hidden = false;
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderCharts(series, discIndex, discFrac, earliestIndex, p) {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.font.family = '"Times New Roman", Times, serif';
    Chart.defaults.font.size = 13;
    Object.keys(state.charts).forEach(function (k) { state.charts[k].destroy(); });
    state.charts = {};
    var discPos = discIndex + discFrac;
    var tick = function (v) { return fmtDate(posToDate(series, v), false); };
    var xAxis = {
      type: 'linear', min: earliestIndex, max: discPos,
      ticks: { callback: tick, maxTicksLimit: 8, maxRotation: 0, autoSkip: true },
      grid: { color: '#eef2f1' }
    };
    var tooltipTitle = function (items) { return items.length ? fmtDate(posToDate(series, items[0].parsed.x)) : ''; };

    // Temperature chart: one line per source.
    var colours = { land: '#1f5f5b', era5: '#7a8fb8', site: '#b5652a' };
    var datasets = ['land', 'era5', 'site'].map(function (src) {
      var pts = [];
      for (var i = earliestIndex; i <= discIndex; i++) {
        pts.push({ x: i, y: series[i].source === src ? series[i].T : null });
      }
      return { label: T.SOURCES[src], data: pts, borderColor: colours[src], backgroundColor: colours[src], borderWidth: 1.6, pointRadius: 0, spanGaps: false };
    }).filter(function (ds) { return ds.data.some(function (pt) { return pt.y !== null; }); });

    state.charts.temp = new Chart($('chart-temp'), {
      type: 'line',
      data: { datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, parsing: false, animation: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: { x: xAxis, y: { title: { display: true, text: 'Temperature (°C)' }, grid: { color: '#eef2f1' } } },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 14 } },
          tooltip: { callbacks: { title: tooltipTitle, label: function (c) { return ' ' + c.parsed.y.toFixed(1) + ' °C'; } } }
        }
      }
    });

    // ADH chart: degree hours accumulated since estimated colonisation, for the basis species.
    function forward(pass) {
      return pass.series.map(function (pt) { return { x: pt.pos, y: pass.totalADH - pt.adh }; }).reverse();
    }
    var adhSets = [{
      label: 'Longest PMImin (starting with a full ' + lower(p.species.stages[p.observedStage].stage) + ')',
      data: forward(p.longest), borderColor: '#1f5f5b', backgroundColor: '#1f5f5b', borderWidth: 2, pointRadius: 0
    }];
    if (p.observedStage > 0) {
      adhSets.push({
        label: 'Shortest PMImin (' + lower(p.species.stages[p.observedStage].stage) + ' just reached)',
        data: forward(p.shortest), borderColor: '#b5652a', backgroundColor: '#b5652a', borderWidth: 2, borderDash: [6, 4], pointRadius: 0
      });
    }
    // Caption used in the PDF report only.
    state.adhCaption = [{ t: 'Degree hours accumulated from the estimated colonisation to discovery for ' },
      { t: p.species.species, i: true },
      { t: ', using the stage specific developmental threshold (D0) of each stage.' }];
    state.charts.adh = new Chart($('chart-adh'), {
      type: 'line',
      data: { datasets: adhSets },
      options: {
        responsive: true, maintainAspectRatio: false, parsing: false, animation: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: { x: xAxis, y: { beginAtZero: true, title: { display: true, text: 'Accumulated degree hours' }, grid: { color: '#eef2f1' } } },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 14 } },
          tooltip: { callbacks: { title: tooltipTitle, label: function (c) { return ' ' + Math.round(c.parsed.y) + ' degree hours'; } } }
        }
      }
    });
  }

  // Each parameter set used (same species object entered twice counts once).
  function usedSpecies(results) {
    var list = [];
    results.forEach(function (r) {
      var found = list.filter(function (u) { return u.sp === r.species; })[0];
      if (found) found.maxStage = Math.max(found.maxStage, r.observedStage);
      else list.push({ sp: r.species, maxStage: r.observedStage });
    });
    return list;
  }

  function methodOf(sp) { return String(sp.method || DATA.method || '').replace(/-/g, ' '); }
  function refText(sp) { return sp.reference + (sp.doi ? ' (doi ' + sp.doi + ')' : ''); }

  function paramsForReport(results) {
    return usedSpecies(results).map(function (u) {
      return {
        species: u.sp.species,
        detail: u.sp.family + ', ' + u.sp.reproduction + '. Reference: ' + refText(u.sp) + '. Method: ' + methodOf(u.sp),
        rows: u.sp.stages.map(function (st, i) {
          return [st.stage, st.D0.toFixed(2), st.K.toFixed(1), i <= u.maxStage ? 'Yes' : 'No'];
        })
      };
    });
  }

  $('pdf-btn').addEventListener('click', function () {
    if (!state.report) return;
    if (!window.BWReport || !window.jspdf) {
      alert('The PDF library could not be loaded. Check your internet connection and reload the page.');
      return;
    }
    var charts = [];
    if (state.charts.temp) charts.push({ title: 'Hourly temperature', caption: 'Temperature used for each hour, coloured by source.', canvas: state.charts.temp.canvas });
    if (state.charts.adh) charts.push({ title: 'Accumulated degree hours', caption: state.report.adhCaption, canvas: state.charts.adh.canvas });
    // Draw the charts at a higher resolution while the PDF is made, so they print sharply.
    var live = Object.keys(state.charts).map(function (k) { return state.charts[k]; });
    live.forEach(function (ch) { ch.options.devicePixelRatio = 3; ch.resize(); });
    try {
      window.BWReport.generate(state.report, charts);
    } catch (err) {
      if (window.console) console.error(err);
      alert('The PDF report could not be created.');
    }
    live.forEach(function (ch) { delete ch.options.devicePixelRatio; ch.resize(); });
  });

  function renderParams(results) {
    // Only warn when the built in list had to be used; the source is always recorded in the PDF.
    var html = state.paramSource === 'online' ? '' : '<p class="notice">' + esc(sourceText()) + '</p>';
    usedSpecies(results).forEach(function (u) {
      var sp = u.sp, maxStage = u.maxStage;
      html += '<h3><em>' + esc(sp.species) + '</em> <span class="param-detail">(' + esc(sp.family) + ', ' + esc(sp.reproduction) + '). Reference: ' + esc(refText(sp)) + '. Method: ' + esc(methodOf(sp)) + '</span></h3>' +
        '<div class="table-wrap"><table><thead><tr><th>Stage</th><th class="num">D0 (°C)</th><th class="num">K (degree hours)</th></tr></thead><tbody>' +
        sp.stages.map(function (st, i) {
          return '<tr class="' + (i <= maxStage ? 'primary' : '') + '"><td>' + esc(st.stage) + '</td><td class="num">' + st.D0.toFixed(2) + '</td><td class="num">' + st.K.toFixed(1) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    });
    $('params').innerHTML = html;
  }

  function sourceText() {
    return state.paramSource === 'online'
      ? 'Species parameters were read from the Bug Witness species database (approved records).'
      : 'Species parameters were read from the list built into the app, because the online species database could not be reached.';
  }

  // Discovery time: hour dropdown 00 to 23 with the 12 hour form; minute box (type or pick 00 to 59).
  (function fillTimeInputs() {
    var hours = '', mins = '';
    for (var h = 0; h < 24; h++) {
      var h12 = h % 12 === 0 ? 12 : h % 12;
      hours += '<option value="' + pad(h) + '">' + pad(h) + ' (' + h12 + ' ' + (h < 12 ? 'AM' : 'PM') + ')</option>';
    }
    for (var m = 0; m < 60; m++) mins += '<option value="' + pad(m) + '"></option>';
    $('disc-hour').insertAdjacentHTML('beforeend', hours);
    $('minute-list').innerHTML = mins;
  })();

  var MINUTE_ERROR = 'Minute must be a whole number from 00 to 59.';

  // Returns the minute as two digits ("07"), '' when empty, or null when invalid.
  function readMinute() {
    var v = $('disc-min').value.trim();
    if (v === '') return '';
    if (!/^\d{1,2}$/.test(v) || +v > 59) return null;
    return pad(+v);
  }
  function showMinuteError(show) {
    $('disc-min').setAttribute('aria-invalid', show ? 'true' : 'false');
    $('disc-min-error').textContent = show ? MINUTE_ERROR : '';
    $('disc-min-error').hidden = !show;
  }
  // Check while typing; tidy to two digits when the box is left or a value is picked.
  $('disc-min').addEventListener('input', function () { showMinuteError(readMinute() === null); });
  $('disc-min').addEventListener('change', function () {
    var m = readMinute();
    if (m) this.value = m;
    showMinuteError(m === null);
  });

  // ---------------------------------------------------------------- start
  initMap();
  $('add-species').disabled = true;
  window.BWDB.loadSpecies().then(function (res) {
    DATA = res.data;
    state.paramSource = res.source;
    $('add-species').disabled = false;
    addSpeciesRow();
  });
})();
