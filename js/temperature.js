// Bug Witness: temperature retrieval (Open Meteo archive) and site record handling.
// Only coordinates and dates are sent to Open Meteo. Case details never leave the browser.
(function (global) {
  'use strict';

  var ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';

  var SOURCES = {
    land: 'ERA5 Land reanalysis (Open Meteo)',
    era5: 'ERA5 reanalysis (Open Meteo), used where ERA5 Land has no value',
    site: 'Site temperature records (uploaded)'
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Local site times are handled as plain wall clock values. We store them in
  // Date objects using UTC fields only, so the user's own computer time zone never matters.
  function keyToDate(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(key);
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  }
  function dateToKey(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
      'T' + pad(d.getUTCHours()) + ':00';
  }
  function dateToDay(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function addDays(d, n) { return new Date(d.getTime() + n * 86400000); }

  /** Fetch hourly 2 m temperature (ERA5 Land and ERA5) in the site's local time zone. */
  function fetchArchive(lat, lon, startDay, endDay) {
    var url = ARCHIVE_URL +
      '?latitude=' + encodeURIComponent(lat.toFixed(4)) +
      '&longitude=' + encodeURIComponent(lon.toFixed(4)) +
      '&start_date=' + startDay + '&end_date=' + endDay +
      '&hourly=temperature_2m&models=era5_land,era5&timezone=auto';
    return fetch(url).then(function (resp) {
      return resp.json().catch(function () { return {}; }).then(function (body) {
        if (!resp.ok || body.error) {
          var e = new Error(body.reason || ('Open Meteo returned status ' + resp.status));
          e.apiReason = body.reason || '';
          throw e;
        }
        var h = body.hourly || {};
        return {
          timezone: body.timezone,
          timezoneAbbr: body.timezone_abbreviation,
          gridLat: body.latitude,
          gridLon: body.longitude,
          elevation: body.elevation,
          times: h.time || [],
          land: h.temperature_2m_era5_land || [],
          era5: h.temperature_2m_era5 || []
        };
      });
    });
  }

  /**
   * Combine reanalysis and site records into one hourly series.
   * Site records replace reanalysis for the hours they cover.
   */
  function buildSeries(archive, siteMap) {
    var out = [];
    for (var i = 0; i < archive.times.length; i++) {
      var key = archive.times[i];
      var T = null, source = null;
      if (siteMap && Object.prototype.hasOwnProperty.call(siteMap, key)) {
        T = siteMap[key]; source = 'site';
      } else if (archive.land[i] !== null && archive.land[i] !== undefined) {
        T = archive.land[i]; source = 'land';
      } else if (archive.era5[i] !== null && archive.era5[i] !== undefined) {
        T = archive.era5[i]; source = 'era5';
      }
      out.push({ key: key, T: T, source: source });
    }
    return out;
  }

  /** Group the series between two indices into periods of the same source. */
  function sourcePeriods(series, fromIndex, toIndex) {
    var periods = [];
    for (var i = Math.max(0, fromIndex); i <= toIndex && i < series.length; i++) {
      var src = series[i].source || 'missing';
      var last = periods[periods.length - 1];
      if (last && last.source === src) { last.toIndex = i; last.count++; }
      else periods.push({ source: src, fromIndex: i, toIndex: i, count: 1 });
    }
    return periods;
  }

  /**
   * Parse a CSV of hourly site temperatures. First column date and time in site
   * local time (YYYY-MM-DD HH:MM or DD/MM/YYYY HH:MM), second column temperature in C.
   * Several readings in the same hour are averaged.
   */
  function parseSiteCsv(text) {
    var lines = text.replace(/^﻿/, '').split(/\r?\n/);
    var sums = {}, counts = {};
    var problems = [];
    var used = 0;
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li].trim();
      if (!line) continue;
      var parts = line.split(/[;,\t]/).map(function (p) { return p.trim().replace(/^"|"$/g, ''); });
      if (parts.length < 2) { problems.push(li + 1); continue; }
      var dt = parts[0], tempText = parts[1];
      // Allow date and time in separate columns.
      if (parts.length >= 3 && /^\d{1,2}:\d{2}/.test(parts[1])) { dt = parts[0] + ' ' + parts[1]; tempText = parts[2]; }
      var T = parseFloat(tempText.replace(',', '.'));
      var d = parseDateTime(dt);
      if (!d || isNaN(T)) {
        if (li === 0) continue; // header row
        problems.push(li + 1); continue;
      }
      var key = dateToKey(d);
      sums[key] = (sums[key] || 0) + T;
      counts[key] = (counts[key] || 0) + 1;
      used++;
    }
    var map = {};
    var keys = Object.keys(sums).sort();
    keys.forEach(function (k) { map[k] = sums[k] / counts[k]; });
    return { map: map, hours: keys.length, readings: used, first: keys[0] || null, last: keys[keys.length - 1] || null, problems: problems };
  }

  function parseDateTime(s) {
    var m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})[ T]+(\d{1,2}):(\d{2})/.exec(s);
    if (m) return mk(+m[1], +m[2], +m[3], +m[4], +m[5]);
    m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})[ T]+(\d{1,2}):(\d{2})/.exec(s);
    if (m) return mk(+m[3], +m[2], +m[1], +m[4], +m[5]);
    return null;
  }
  function mk(y, mo, d, h, mi) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
    var dt = new Date(Date.UTC(y, mo - 1, d, h, mi));
    if (dt.getUTCDate() !== d) return null;
    return dt;
  }

  global.BWTemp = {
    SOURCES: SOURCES,
    keyToDate: keyToDate,
    dateToKey: dateToKey,
    dateToDay: dateToDay,
    addDays: addDays,
    fetchArchive: fetchArchive,
    buildSeries: buildSeries,
    sourcePeriods: sourcePeriods,
    parseSiteCsv: parseSiteCsv
  };
})(window);
