// Bug Witness: reviewer login icon in the page header (all pages).
// Logged out: the person icon opens a small login form.
// Logged in: shows the email, a "Review submissions" link and "Log out".
// Login uses Supabase Auth; the session is kept by the browser and shared by all pages.
(function () {
  'use strict';

  var box = document.getElementById('account');
  if (!box || !window.BWDB) return;
  var client = window.BWDB.getClient();
  if (!client) { box.hidden = true; return; }

  var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  var state = { user: null, reviewer: false, open: false, busy: false, error: '', email: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function render() {
    var u = state.user;
    var html = '<button type="button" class="account-btn' + (u ? ' in' : '') + '" aria-haspopup="true" aria-expanded="' + state.open + '"' +
      ' aria-label="' + (u ? 'Reviewer menu for ' + esc(u.email) : 'Reviewer log in') + '" title="' + (u ? esc(u.email) : 'Reviewer log in') + '">' +
      '<span class="account-icon">' + ICON + '</span>' +
      (u ? '<span class="account-email">' + esc(u.email) + '</span>' : '') + '</button>';

    if (state.open) {
      html += '<div class="account-panel" role="dialog" aria-label="' + (u ? 'Reviewer menu' : 'Reviewer log in') + '">';
      if (u) {
        html += '<p class="account-who">Logged in as<br><strong>' + esc(u.email) + '</strong></p>' +
          (state.reviewer
            ? '<a class="account-link" href="review.html">Review submissions</a>'
            : '<p class="hint">This account is not a reviewer.</p>') +
          '<button type="button" class="btn btn-secondary account-logout">Log out</button>';
      } else {
        html += '<form class="account-form" novalidate>' +
          '<h2>Reviewer log in</h2>' +
          '<label for="acc-email">Email</label><input type="email" id="acc-email" autocomplete="username" value="' + esc(state.email || '') + '">' +
          '<label for="acc-pass">Password</label><input type="password" id="acc-pass" autocomplete="current-password">' +
          (state.error ? '<p class="account-error" role="alert">' + esc(state.error) + '</p>' : '') +
          '<button type="submit" class="btn btn-primary btn-small"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? 'Logging in…' : 'Log in') + '</button>' +
          '<p class="hint">Reviewer accounts are created by the Bug Witness team.</p>' +
          '</form>';
      }
      html += '</div>';
    }
    box.innerHTML = html;

    var form = box.querySelector('.account-form');
    if (form) {
      form.addEventListener('submit', onLogin);
      if (!state.busy) setTimeout(function () {
        var e = box.querySelector(state.email ? '#acc-pass' : '#acc-email'); if (e) e.focus();
      }, 0);
    }
    var out = box.querySelector('.account-logout');
    if (out) out.addEventListener('click', function () { client.auth.signOut(); });
  }

  function onLogin(e) {
    e.preventDefault();
    var email = box.querySelector('#acc-email').value.trim();
    var pass = box.querySelector('#acc-pass').value;
    state.email = email;
    if (!email || !pass) { state.error = 'Enter your email and password.'; render(); return; }
    state.busy = true; state.error = ''; render();
    client.auth.signInWithPassword({ email: email, password: pass }).then(function (res) {
      state.busy = false;
      if (res.error) { state.error = 'Log in failed. Check your email and password.'; render(); }
      // On success the auth listener below updates the widget.
    }, function () {
      state.busy = false; state.error = 'The login service could not be reached.'; render();
    });
  }

  function setUser(user) {
    if (!user) { state.user = null; state.reviewer = false; render(); return; }
    var changed = !state.user || state.user.id !== user.id;
    state.user = user;
    if (changed) {
      // If the user just logged in through this panel, it stays open and now shows the menu.
      state.reviewer = false;
      render();
      client.from('reviewers').select('user_id').eq('user_id', user.id).maybeSingle().then(function (res) {
        state.reviewer = !res.error && !!res.data;
        render();
      });
    }
  }

  // Open and close the panel.
  box.addEventListener('click', function (e) {
    e.stopPropagation(); // clicks inside the widget never count as "outside"
    if (e.target.closest('.account-btn')) {
      state.open = !state.open; state.error = ''; render();
    }
  });
  document.addEventListener('click', function (e) {
    if (state.open && !box.contains(e.target)) { state.open = false; render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) { state.open = false; render(); box.querySelector('.account-btn').focus(); }
  });

  // Follow log in and log out from any part of the page (also the review page form).
  client.auth.onAuthStateChange(function (event, session) {
    // Run outside the callback, as Supabase recommends.
    setTimeout(function () {
      if (event === 'SIGNED_OUT') state.open = false;
      setUser(session && session.user ? session.user : null);
    }, 0);
  });

  render();
})();
