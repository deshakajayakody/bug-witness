// Bug Witness: custom dropdown that can show italic text (for scientific names).
// The browser's own dropdown cannot show italics on most systems, so this replaces
// how a <select> looks while keeping the <select> itself (hidden) as the place where
// the chosen value is stored. Other code keeps reading and listening to the <select>.
// Works with mouse, touch and keyboard (arrows, Home, End, Enter, Escape, typing letters).
(function (global) {
  'use strict';

  var openPicker = null; // only one list open at a time

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /**
   * select:      the <select> to replace visually (its options and optgroups are used).
   * renderLabel: function (option) returning HTML for one option, for example an italic name.
   */
  function attach(select, renderLabel) {
    renderLabel = renderLabel || function (o) { return esc(o.text); };
    var id = select.id || ('pick' + Math.random().toString(36).slice(2));
    var wrap = document.createElement('div');
    wrap.className = 'picker';
    wrap.innerHTML =
      '<button type="button" class="picker-btn" id="' + id + '-btn" aria-haspopup="listbox" aria-expanded="false">' +
      '<span class="picker-value"></span>' +
      '<svg class="picker-caret" viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' +
      '</button>' +
      '<ul class="picker-list" id="' + id + '-list" role="listbox" tabindex="-1" hidden></ul>';
    select.parentNode.insertBefore(wrap, select.nextSibling);
    select.classList.add('picker-native');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');

    // Point the field's label at the new button.
    var label = document.querySelector('label[for="' + id + '"]');
    if (label) label.setAttribute('for', id + '-btn');

    var btn = wrap.querySelector('.picker-btn');
    var list = wrap.querySelector('.picker-list');
    var valueEl = wrap.querySelector('.picker-value');
    if (label) {
      if (!label.id) label.id = id + '-label';
      btn.setAttribute('aria-labelledby', label.id + ' ' + id + '-btn');
      list.setAttribute('aria-labelledby', label.id);
    }

    var items = [];   // { el, option }
    var active = -1;  // highlighted item while the list is open
    var typed = '', typedTimer = null;

    function build() {
      var html = '', n = 0;
      items = [];
      Array.prototype.forEach.call(select.children, function (child) {
        if (child.tagName === 'OPTGROUP') {
          html += '<li class="picker-group" role="presentation">' + esc(child.label) + '</li>';
          Array.prototype.forEach.call(child.children, function (o) { html += optionHtml(o, n++); });
        } else if (child.tagName === 'OPTION' && child.value !== '') {
          html += optionHtml(child, n++);
        }
      });
      list.innerHTML = html;
      Array.prototype.forEach.call(list.querySelectorAll('[role=option]'), function (el) {
        items.push({ el: el, option: select.querySelector('option[value="' + el.getAttribute('data-value') + '"]') });
      });
      refresh();
    }
    function optionHtml(o, n) {
      return '<li class="picker-option" role="option" id="' + id + '-opt' + n + '" data-value="' + esc(o.value) +
        '" aria-selected="false">' + renderLabel(o) + '</li>';
    }

    // Show the chosen value on the button.
    function refresh() {
      var o = select.options[select.selectedIndex];
      var chosen = o && o.value !== '';
      valueEl.innerHTML = chosen ? renderLabel(o) : esc(o ? o.text : '');
      valueEl.classList.toggle('picker-placeholder', !chosen);
      items.forEach(function (it) { it.el.setAttribute('aria-selected', String(it.option === o)); });
    }

    function setActive(i) {
      if (!items.length) return;
      active = Math.max(0, Math.min(items.length - 1, i));
      items.forEach(function (it, k) { it.el.classList.toggle('active', k === active); });
      list.setAttribute('aria-activedescendant', items[active].el.id);
      var el = items[active].el;
      if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop - 30;
      else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
    }

    function open() {
      if (openPicker && openPicker !== api) openPicker.close(false);
      openPicker = api;
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      wrap.classList.add('open');
      var cur = -1;
      items.forEach(function (it, k) { if (it.option.selected) cur = k; });
      setActive(cur < 0 ? 0 : cur);
      list.focus();
    }
    function close(focusButton) {
      list.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      wrap.classList.remove('open');
      if (openPicker === api) openPicker = null;
      if (focusButton) btn.focus();
    }
    function choose(i) {
      var it = items[i];
      if (!it) return;
      if (select.value !== it.option.value) {
        select.value = it.option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      refresh();
      close(true);
    }

    btn.addEventListener('click', function () { if (list.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('[role=option]');
      if (!li) return;
      items.forEach(function (it, k) { if (it.el === li) choose(k); });
    });
    list.addEventListener('mousemove', function (e) {
      var li = e.target.closest('[role=option]');
      if (!li) return;
      items.forEach(function (it, k) { if (it.el === li && k !== active) setActive(k); });
    });
    list.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
      else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Tab') { close(false); }
      else if (e.key.length === 1 && /\S/.test(e.key)) {
        // Typing letters jumps to the first matching name.
        typed += e.key.toLowerCase();
        clearTimeout(typedTimer);
        typedTimer = setTimeout(function () { typed = ''; }, 700);
        for (var k = 0; k < items.length; k++) {
          if (items[k].el.textContent.toLowerCase().indexOf(typed) === 0) { setActive(k); break; }
        }
      }
    });
    document.addEventListener('mousedown', function (e) {
      if (!list.hidden && !wrap.contains(e.target)) close(false);
    });
    document.addEventListener('touchstart', function (e) {
      if (!list.hidden && !wrap.contains(e.target)) close(false);
    }, { passive: true });
    // If other code changes the <select>, show the new value.
    select.addEventListener('change', refresh);

    var api = { close: close, rebuild: build, refresh: refresh };
    build();
    return api;
  }

  global.BWPicker = { attach: attach };
})(window);
