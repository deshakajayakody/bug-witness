(function (global) {
  'use strict';

  function backwardPass(hours, discIndex, discFrac, stages, startStage) {
    var discPos = discIndex + discFrac;
    var out = {
      startStage: startStage,
      complete: true,
      reason: null,
      gapIndex: null,
      hours: 0,
      totalADH: 0,
      stageSpans: [],
      series: [{ pos: discPos, adh: 0 }],
      earliestIndex: discIndex
    };
    if (startStage < 0) return out;

    var s = startStage;
    var need = stages[s].K;
    var elapsed = 0;
    var adh = 0;
    var stageStartElapsed = 0;
    var EPS = 1e-9;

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
        var rate = Math.max(T - stages[s].D0, 0);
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

  function pickPrimary(results) {
    var best = -1;
    for (var i = 0; i < results.length; i++) {
      if (best < 0 || results[i].longest.hours > results[best].longest.hours) best = i;
    }
    return best;
  }

  function estimateDaysNeeded(species, observedStage) {
    var sumK = 0;
    for (var i = 0; i <= observedStage; i++) sumK += species.stages[i].K;
    return Math.ceil(sumK / 8 / 24) + 3;
  }

  global.BWCalc = {
    backwardPass: backwardPass,
    estimateSpecies: estimateSpecies,
    pickPrimary: pickPrimary,
    estimateDaysNeeded: estimateDaysNeeded
  };
})(window);
