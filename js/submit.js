// Bug Witness: species parameter submission form.
// Sends a new parameter set to the Supabase table "submissions" as pending.
// The public can only add submissions; they cannot read them back.
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var STAGES = {
    oviparous: ['Egg', 'First instar', 'Second instar', 'Third instar', 'Pupa'],
    larviparous: ['First instar', 'Second instar', 'Third instar', 'Pupa']
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setStatus(msg, kind) {
    var el = $('status');
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.innerHTML = msg;
  }

  // ---------------------------------------------------------------- stage rows
  function addStageRow(name) {
    var tr = document.createElement('tr');
    tr.innerHTML =
      '<td><input type="text" class="st-name" maxlength="60" value="' + esc(name || '') + '" aria-label="Stage name"></td>' +
      '<td><input type="number" class="st-d0" step="any" aria-label="D0 in degrees C"></td>' +
      '<td><input type="number" class="st-k" step="any" min="0" aria-label="K in degree hours"></td>' +
      '<td><button type="button" class="btn btn-remove">Remove</button></td>';
    tr.querySelector('.btn-remove').addEventListener('click', function () { tr.remove(); });
    $('stage-rows').appendChild(tr);
  }

  function resetStages() {
    var rows = $('stage-rows').querySelectorAll('tr');
    var anyValues = Array.prototype.some.call(rows, function (tr) {
      return tr.querySelector('.st-d0').value || tr.querySelector('.st-k').value;
    });
    if (anyValues) return; // do not wipe values the user has typed
    $('stage-rows').innerHTML = '';
    STAGES[$('f-repro').value].forEach(addStageRow);
  }

  $('add-stage').addEventListener('click', function () { addStageRow(''); });
  $('f-repro').addEventListener('change', resetStages);
  resetStages();

  // ---------------------------------------------------------------- read and check
  function readForm() {
    var errors = [];
    var val = function (id) { return $(id).value.trim(); };
    var rec = {
      species: val('f-species').replace(/\s+/g, ' '),
      family: val('f-family'),
      reproduction: $('f-repro').value,
      method: val('f-method'),
      reference: val('f-reference'),
      doi: val('f-doi').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || null,
      submitter_name: val('f-name'),
      submitter_email: val('f-email'),
      notes: val('f-notes') || null,
      stages: []
    };

    if (rec.species.length < 3) errors.push('Enter the species name.');
    if (rec.family.length < 3) errors.push('Enter the family.');
    if (rec.method.length < 3) errors.push('Enter the method used to estimate the parameters.');
    if (rec.reference.length < 3) errors.push('Enter the full reference.');
    if (!rec.submitter_name) errors.push('Enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rec.submitter_email)) errors.push('Enter a valid email address.');
    if (!$('f-consent').checked) errors.push('Tick the confirmation box.');

    var rows = $('stage-rows').querySelectorAll('tr');
    rows.forEach(function (tr, i) {
      var name = tr.querySelector('.st-name').value.trim();
      var d0 = parseFloat(tr.querySelector('.st-d0').value);
      var k = parseFloat(tr.querySelector('.st-k').value);
      if (!name && isNaN(d0) && isNaN(k)) return; // empty row
      if (!name) errors.push('Stage ' + (i + 1) + ': enter the stage name.');
      if (isNaN(d0) || d0 < -10 || d0 > 45) errors.push('Stage ' + (i + 1) + ': D0 must be a number between −10 and 45 °C.');
      if (isNaN(k) || k <= 0 || k > 100000) errors.push('Stage ' + (i + 1) + ': K must be a positive number of degree hours.');
      rec.stages.push({ stage: name, D0: d0, K: k });
    });
    if (!rec.stages.length) errors.push('Enter at least one stage.');
    if (rec.stages.length > 10) errors.push('Enter at most 10 stages.');

    return { rec: rec, errors: errors };
  }

  // ---------------------------------------------------------------- send
  $('sub-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if ($('f-website').value) return; // filled in by a robot
    var r = readForm();
    if (r.errors.length) {
      setStatus('<strong>Please check the form:</strong><ul>' + r.errors.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>', 'error');
      return;
    }
    var client = window.BWDB.getClient();
    if (!client) {
      setStatus('The species database could not be reached. Check your internet connection and try again.', 'error');
      return;
    }
    $('sub-btn').disabled = true;
    setStatus('Sending…', 'busy');
    client.from('submissions').insert(r.rec).then(function (res) {
      $('sub-btn').disabled = false;
      if (res.error) {
        if (window.console) console.error(res.error);
        setStatus('The submission could not be saved. Please check the values and try again.', 'error');
        return;
      }
      setStatus('Thank you. Your submission for <em>' + esc(r.rec.species) + '</em> has been sent for review.', 'ok');
      $('sub-form').reset();
      $('stage-rows').innerHTML = '';
      resetStages();
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    }, function (err) {
      $('sub-btn').disabled = false;
      if (window.console) console.error(err);
      setStatus('The species database could not be reached. Check your internet connection and try again.', 'error');
    });
  });
})();
