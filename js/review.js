// Bug Witness: reviewer page. Reviewers log in with Supabase Auth, then approve or
// reject submissions. The database rules (Row Level Security) make sure only
// accounts listed in the reviewers table can see or change submissions.
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var client = window.BWDB.getClient();
  var filter = 'pending';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function setStatus(msg, kind) {
    var el = $('status');
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.innerHTML = msg;
  }
  function show(view) {
    $('login-card').hidden = view !== 'login';
    $('review-card').hidden = view !== 'review';
  }

  if (!client) {
    setStatus('The species database could not be reached. Check your internet connection and reload the page.', 'error');
    return;
  }

  // ---------------------------------------------------------------- log in and out
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('l-email').value.trim(), pass = $('l-pass').value;
    if (!email || !pass) { setStatus('Enter your email and password.', 'error'); return; }
    $('login-btn').disabled = true;
    setStatus('Logging in…', 'busy');
    client.auth.signInWithPassword({ email: email, password: pass }).then(function (res) {
      $('login-btn').disabled = false;
      $('l-pass').value = '';
      if (res.error) { setStatus('Log in failed. Check your email and password.', 'error'); return; }
      setStatus('');
      // The auth listener at the bottom shows the submissions.
    });
  });

  $('logout-btn').addEventListener('click', function () {
    client.auth.signOut(); // the auth listener at the bottom updates the page
  });

  // ---------------------------------------------------------------- after log in
  function start(user) {
    client.from('reviewers').select('user_id').eq('user_id', user.id).maybeSingle().then(function (res) {
      if (res.error || !res.data) {
        setStatus('This account is not a reviewer. Ask the Bug Witness team to add you, or log out.', 'error');
        show('review');
        $('sub-list').innerHTML = '';
        document.querySelector('.tabs').hidden = true;
        return;
      }
      document.querySelector('.tabs').hidden = false;
      show('review');
      load();
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) {
    b.addEventListener('click', function () {
      filter = b.getAttribute('data-filter');
      Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (x) {
        x.setAttribute('aria-pressed', String(x === b));
      });
      load();
    });
  });

  function load() {
    $('sub-list').innerHTML = '<p class="hint">Loading…</p>';
    client.from('submissions').select('*').eq('status', filter)
      .order(filter === 'pending' ? 'created_at' : 'reviewed_at', { ascending: filter === 'pending' })
      .limit(200)
      .then(function (res) {
        if (res.error) {
          $('sub-list').innerHTML = '';
          setStatus('Submissions could not be loaded. Please reload the page.', 'error');
          return;
        }
        render(res.data || []);
      });
  }

  function render(rows) {
    if (!rows.length) {
      $('sub-list').innerHTML = '<p class="hint">No ' + filter + ' submissions.</p>';
      return;
    }
    $('sub-list').innerHTML = rows.map(function (s) {
      var stages = Array.isArray(s.stages) ? s.stages : [];
      var doi = s.doi && /^10\.\S+$/.test(s.doi)
        ? ' <a href="https://doi.org/' + esc(encodeURI(s.doi)) + '" target="_blank" rel="noopener noreferrer">doi ' + esc(s.doi) + '</a>'
        : (s.doi ? ' doi ' + esc(s.doi) : '');
      var html = '<article class="sub-card" data-id="' + esc(s.id) + '">' +
        '<h3><em>' + esc(s.species) + '</em> <span class="pill ' + esc(s.status) + '">' + esc(s.status) + '</span></h3>' +
        '<p class="sub-meta">' + esc(s.family) + ', ' + esc(s.reproduction) + '. Submitted ' + esc(fmt(s.created_at)) +
        ' by ' + esc(s.submitter_name) + ' (<a href="mailto:' + esc(s.submitter_email) + '">' + esc(s.submitter_email) + '</a>).</p>' +
        '<p><strong>Reference:</strong> ' + esc(s.reference) + doi + '</p>' +
        '<p><strong>Method:</strong> ' + esc(s.method) + '</p>' +
        '<div class="table-wrap"><table><thead><tr><th>Stage</th><th class="num">D0 (°C)</th><th class="num">K (degree hours)</th></tr></thead><tbody>' +
        stages.map(function (st) {
          return '<tr><td>' + esc(st.stage) + '</td><td class="num">' + esc(st.D0) + '</td><td class="num">' + esc(st.K) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (s.notes ? '<p><strong>Notes from submitter:</strong> ' + esc(s.notes) + '</p>' : '');

      if (s.status === 'pending') {
        html += '<label for="rn-' + esc(s.id) + '" style="margin-top:10px">Review notes (optional, kept with the record)</label>' +
          '<textarea id="rn-' + esc(s.id) + '" class="review-notes" maxlength="2000"></textarea>' +
          '<div class="sub-actions">' +
          '<button type="button" class="btn btn-approve" data-act="approve">Approve and add to species list</button>' +
          '<button type="button" class="btn btn-reject" data-act="reject">Reject</button></div>';
      } else {
        html += '<p class="sub-meta">Reviewed ' + esc(fmt(s.reviewed_at)) + (s.review_notes ? '. Notes: ' + esc(s.review_notes) : '') + '</p>';
      }
      return html + '</article>';
    }).join('');
  }

  $('sub-list').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn) return;
    var card = btn.closest('.sub-card');
    var act = btn.getAttribute('data-act');
    var species = card.querySelector('h3 em').textContent;

    // First click: ask for confirmation inside the card (so the species name can be shown in italics).
    if (act === 'approve' || act === 'reject') {
      var box = card.querySelector('.confirm-box');
      if (box) box.remove();
      box = document.createElement('div');
      box.className = 'confirm-box';
      box.innerHTML = '<p>' + (act === 'approve'
          ? 'Approve <em>' + esc(species) + '</em>? It will be added to the species list used by the app.'
          : 'Reject the submission for <em>' + esc(species) + '</em>?') + '</p>' +
        '<div class="sub-actions">' +
        '<button type="button" class="btn ' + (act === 'approve' ? 'btn-approve' : 'btn-reject') + '" data-act="confirm-' + act + '">' +
        (act === 'approve' ? 'Yes, approve' : 'Yes, reject') + '</button>' +
        '<button type="button" class="btn btn-secondary" data-act="cancel" style="margin-top:0">Cancel</button></div>';
      card.appendChild(box);
      box.querySelector('button').focus();
      return;
    }
    if (act === 'cancel') { card.querySelector('.confirm-box').remove(); return; }

    // Confirmed.
    act = act === 'confirm-approve' ? 'approve' : 'reject';
    var id = card.getAttribute('data-id');
    var notes = card.querySelector('.review-notes').value.trim() || null;
    Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = true; });
    var fn = act === 'approve' ? 'approve_submission' : 'reject_submission';
    client.rpc(fn, { p_id: id, p_notes: notes }).then(function (res) {
      if (res.error) {
        Array.prototype.forEach.call(card.querySelectorAll('button'), function (b) { b.disabled = false; });
        var dup = /duplicate key|unique/i.test(res.error.message || '');
        setStatus(dup
          ? 'This species with this reference is already in the species list, so it was not added again. You can reject the submission.'
          : 'The action could not be completed. Please reload the page and try again.', 'error');
        return;
      }
      setStatus(act === 'approve'
        ? '<em>' + esc(species) + '</em> was approved and added to the species list.'
        : 'The submission for <em>' + esc(species) + '</em> was rejected.', 'ok');
      load();
    });
  });

  // ---------------------------------------------------------------- start
  // Follows log in and log out, whether done here or with the login icon in the header.
  var currentId = null;
  client.auth.onAuthStateChange(function (event, session) {
    setTimeout(function () { // run outside the callback, as Supabase recommends
      var user = session && session.user;
      if (user) {
        if (user.id !== currentId) { currentId = user.id; setStatus(''); start(user); }
      } else {
        var wasIn = currentId !== null;
        currentId = null;
        $('sub-list').innerHTML = '';
        show('login');
        if (wasIn) setStatus('You have logged out.', 'ok');
      }
    }, 0);
  });
})();
