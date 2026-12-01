// Bug Witness: PMImin calculation by backward thermal summation.
// Pure functions, no network access. Everything runs in the browser.
(function (global) {
  'use strict';

  /*
   * Hourly series format (shared with temperature.js):
   *   hours[i] = { key: 'YYYY-MM-DDTHH:00' (site local time), T: number|null, source: string }
   * The array is chronological, one element per hour. Element i covers the hour
   * that starts at hours[i].key. Positions are measured in "hour index" units:
   * position p means hours[floor(p)].key plus (p - floor(p)) hours.
   *
   * Discovery is at position discIndex + discFrac.
   */

  /**
   * One backward pass from discovery.
   * startStage: index of the first stage to accumulate (stage n-1 for the shortest
   * pass, stage n for the longest). Accumulation continues down to stage 0.
   * startStage < 0 means nothing to accumulate (PMImin = 0).
   *
   * Each hour contributes max(T - D0, 0) x duration, using the D0 of the stage the
   * hour is assigned to. When a stage's K is reached part way through an hour, the
   * rest of that hour is assigned to the next (earlier) stage with its own D0.
   */
  function backwardPass(hours, discIndex, discFrac, stages, startStage) {
    var discPos = discIndex + discFrac;
    var out = {
      startStage: startStage,
      complete: true,
      reason: null,       // 'start' (ran out of data) or 'gap' (missing temperature)
      gapIndex: null,
      hours: 0,           // PMImin in hours
      totalADH: 0,
      stageSpans: [],     // per stage: { stageIndex, hours, adh }
      series: [{ pos: discPos, adh: 0 }], // backward ADH at segment boundaries
      earliestIndex: discIndex
    };
    if (startStage < 0) return out;

    var s = startStage;
    var need = stages[s].K;
    var elapsed = 0;
    var adh = 0;
    var stageStartElapsed = 0;
    var EPS = 1e-9;

    // Segments: first the part of the discovery hour before discovery, then whole hours.
    var idx = discIndex;
    var dur = discFrac;
    if (dur <= EPS) { idx = discIndex - 1; dur = 1; }

    while (s >= 0) {
      if (idx < 0) { out.complete = false; out.reason = 'start'; break; }
      var T = hours[idx].T;
      if (T === null || T === undefined || isNaN(T)) {
        out.complete = false; out.reason = 'gap'; out.gapIndex = idx; break;
      }
      out.earliestIndex = idx;
      var r = dur;
      while (r > EPS && s >= 0) {
        var rate = Math.max(T - stages[s].D0, 0); // degree hours per hour
        if (rate > 0 && need <= rate * r + EPS) {
          var t = need / rate;
          elapsed += t; r -= t; adh += need;
          out.stageSpans.push({ stageIndex: s, hours: elapsed - stageStartElapsed, adh: stages[s].K });
          stageStartElapsed = elapsed;
          s -= 1;
          if (s >= 0) need = stages[s].K;
        } else {
          need -= rate * r; adh += rate * r; elapsed += r; r = 0;
        }
      }
      out.series.push({ pos: discPos - elapsed, adh: adh });
      idx -= 1; dur = 1;
    }

    out.hours = elapsed;
    out.totalADH = adh;
    return out;
  }

  /** Both passes for one species entry. observedStage is the stage index n. */
  function estimateSpecies(hours, discIndex, discFrac, species, observedStage) {
    var stages = species.stages;
    var shortest = backwardPass(hours, discIndex, discFrac, stages, observedStage - 1);
    var longest = backwardPass(hours, discIndex, discFrac, stages, observedStage);
    return {
      species: species,
      observedStage: observedStage,
      shortest: shortest,
      longest: longest,
      complete: shortest.complete && longest.complete
    };
  }

  /** Index of the species whose longest pass reaches furthest back. */
  function pickPrimary(results) {
    var best = -1;
    for (var i = 0; i < results.length; i++) {
      if (best < 0 || results[i].longest.hours > results[best].longest.hours) best = i;
    }
    return best;
  }

  /** Rough number of days of temperatures needed for a longest pass. */
  function estimateDaysNeeded(species, observedStage) {
    var sumK = 0;
    for (var i = 0; i <= observedStage; i++) sumK += species.stages[i].K;
    // Assume about 8 degree hours per hour, plus a margin.
    return Math.ceil(sumK / 8 / 24) + 3;
  }

  global.BWCalc = {
    backwardPass: backwardPass,
    estimateSpecies: estimateSpecies,
    pickPrimary: pickPrimary,
    estimateDaysNeeded: estimateDaysNeeded
  };
})(window);
