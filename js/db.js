(function (global) {
  'use strict';

  var TIMEOUT_MS = 6000;
  var client = null;

  function getClient() {
    var cfg = global.BW_CONFIG;
    if (!client && global.supabase && cfg && cfg.supabaseUrl && cfg.supabaseKey) {
      client = global.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    }
    return client;
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout')); }, ms); })
    ]);
  }

  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  function validRow(r) {
    return r && typeof r.species === 'string' && Array.isArray(r.stages) && r.stages.length > 0 &&
      r.stages.every(function (st) { return st && typeof st.stage === 'string' && isNum(st.D0) && isNum(st.K) && st.K > 0; });
  }

  function loadSpecies() {
    var builtin = global.BW_SPECIES_DATA;
    var fallback = { data: builtin, source: 'builtin' };
    var c = getClient();
    if (!c) return Promise.resolve(fallback);

    var query = c.from('species_parameters')
      .select('id, species, family, reproduction, reference, doi, method, stages')
      .eq('status', 'approved')
      .order('family', { ascending: true })
      .order('species', { ascending: true });

    return withTimeout(query, TIMEOUT_MS).then(function (res) {
      if (res.error || !Array.isArray(res.data)) return fallback;
      var rows = res.data.filter(validRow);
      if (!rows.length) return fallback;
      return {
        source: 'online',
        data: { units: builtin.units, method: builtin.method, species: rows }
      };
    }).catch(function () { return fallback; });
  }

  global.BWDB = { getClient: getClient, loadSpecies: loadSpecies };
})(window);
