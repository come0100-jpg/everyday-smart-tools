/* ==========================================================================
   Everyday Smart Tools — app.js
   All calculations run locally in the browser. No network calls, no storage
   of calculator inputs (only the light/dark theme preference is remembered).
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Small helpers ---------- */

  var $ = function (id) { return document.getElementById(id); };

  function readNum(id, fallback) {
    var el = $(id);
    if (!el) return fallback;
    var raw = String(el.value).replace(/,/g, '').trim();
    var v = parseFloat(raw);
    return isFinite(v) ? v : fallback;
  }

  function nonNeg(v) {
    return isFinite(v) && v > 0 ? v : 0;
  }

  function fmtNum(v, maxFrac) {
    if (!isFinite(v)) return '—';
    var opts = { maximumFractionDigits: maxFrac === undefined ? 2 : maxFrac };
    return new Intl.NumberFormat('en-US', opts).format(v);
  }

  function fmtInt(v) {
    if (!isFinite(v)) return '—';
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v);
  }

  function fmtKwh(v) {
    if (!isFinite(v)) return '—';
    var maxFrac = v > 0 && v < 1 ? 3 : 1;
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: maxFrac }).format(v);
  }

  function fmtUSD(v, digits) {
    if (!isFinite(v)) return '—';
    var d = digits === undefined ? 2 : digits;
    if (digits === undefined && v > 0 && v < 0.01) d = 4;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: Math.min(2, d),
      maximumFractionDigits: d
    }).format(v);
  }

  function fmtCost(v) {
    if (!isFinite(v)) return '—';
    if (v > 0 && v < 0.005) return '<$0.01';
    return fmtUSD(v, 2);
  }

  function fmtKrw(v) {
    if (!isFinite(v)) return '—';
    return '₩' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(v));
  }

  /* ---------- Theme toggle ---------- */

  (function initTheme() {
    var root = document.documentElement;
    var toggle = $('theme-toggle');
    var label = $('theme-label');
    var stored = null;
    try { stored = localStorage.getItem('est-theme'); } catch (e) { /* storage blocked */ }

    var prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var theme = (stored === 'light' || stored === 'dark') ? stored : (prefersDark ? 'dark' : 'light');

    function apply(t) {
      root.setAttribute('data-theme', t);
      if (toggle) {
        toggle.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      }
      if (label) label.textContent = t === 'dark' ? 'Light' : 'Dark';
    }

    apply(theme);

    if (toggle) {
      toggle.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next);
        try { localStorage.setItem('est-theme', next); } catch (e) { /* ignore */ }
      });
    }
  })();

  /* ---------- Tabs ---------- */

  (function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function panelFor(tab) {
      return document.getElementById(tab.getAttribute('aria-controls'));
    }

    function activate(tab, opts) {
      opts = opts || {};
      tabs.forEach(function (t) {
        var selected = t === tab;
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
        t.tabIndex = selected ? 0 : -1;
      });
      tabs.forEach(function (t) {
        var p = panelFor(t);
        if (p) p.hidden = (t !== tab);
      });
      if (opts.focus) tab.focus();
      if (opts.updateHash !== false) {
        try {
          var slug = tab.getAttribute('aria-controls').replace(/^panel-/, '');
          history.replaceState(null, '', '#' + slug);
        } catch (e) { /* file:// or blocked history API */ }
      }
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { activate(tab); });
      tab.addEventListener('keydown', function (e) {
        var idx = null;
        if (e.key === 'ArrowRight') idx = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') idx = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') idx = 0;
        else if (e.key === 'End') idx = tabs.length - 1;
        if (idx !== null) {
          e.preventDefault();
          activate(tabs[idx], { focus: true });
        }
      });
    });

    function syncFromHash() {
      var slug = (location.hash || '').replace(/^#/, '');
      if (!slug) return;
      var match = tabs.filter(function (t) {
        return t.getAttribute('aria-controls') === 'panel-' + slug;
      })[0];
      if (match) activate(match, { updateHash: false });
    }

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
  })();

  /* ---------- 1. Electricity Cost & Standby Power ---------- */

  function updateElectricity() {
    var watts = nonNeg(readNum('e-watts', 0));
    var hoursRaw = nonNeg(readNum('e-hours', 0));
    var hours = Math.min(hoursRaw, 24);
    var standby = nonNeg(readNum('e-standby', 0));
    var rate = nonNeg(readNum('e-rate', 0));

    var onKwh = (watts * hours) / 1000;
    var idleHours = 24 - hours;
    var standbyKwh = (standby * idleHours) / 1000;
    var dayKwh = onKwh + standbyKwh;
    var monthKwh = dayKwh * 30;
    var yearKwh = dayKwh * 365;

    var dayCost = dayKwh * rate;
    var monthCost = monthKwh * rate;
    var yearCost = yearKwh * rate;

    var standbyYearKwh = standbyKwh * 365;
    var standbyYearCost = standbyYearKwh * rate;
    var standbyShare = yearKwh > 0 ? (standbyYearKwh / yearKwh) * 100 : 0;

    $('e-day-cost').textContent = fmtCost(dayCost);
    $('e-day-kwh').textContent = fmtKwh(dayKwh) + ' kWh';
    $('e-month-cost').textContent = fmtCost(monthCost);
    $('e-month-kwh').textContent = fmtKwh(monthKwh) + ' kWh';
    $('e-year-cost').textContent = fmtCost(yearCost);
    $('e-year-kwh-wrap').textContent = fmtCost(yearCost);
    $('e-year-kwh').textContent = fmtKwh(yearKwh) + ' kWh';

    var shareText = standbyShare >= 10 ? standbyShare.toFixed(0) : standbyShare.toFixed(1);
    $('e-standby-year').textContent = fmtCost(standbyYearCost);
    $('e-standby-detail').textContent = fmtKwh(standbyYearKwh) + ' kWh per year · ' + shareText + '% of the total';
    $('e-standby-callout').style.display = (standby > 0 && idleHours > 0) ? '' : 'none';

    var idleText = Number.isInteger(idleHours) ? String(idleHours) : fmtNum(idleHours, 2);
    $('e-breakdown').textContent =
      'Running: ' + fmtKwh(onKwh) + ' kWh/day · Standby: ' + fmtKwh(standbyKwh) +
      ' kWh/day (' + idleText + ' idle hours)';
  }

  /* ---------- 2. USB-C Charging Time Estimator ---------- */

  function fmtDuration(hours) {
    if (!isFinite(hours) || hours < 0) return '—';
    var totalMin = hours * 60;
    if (totalMin < 1) return '< 1 min';
    if (totalMin >= 60) {
      var h = Math.floor(totalMin / 60);
      var m = Math.round(totalMin % 60);
      if (m === 60) { h += 1; m = 0; }
      return m === 0 ? h + ' h' : h + ' h ' + m + ' min';
    }
    return Math.round(totalMin) + ' min';
  }

  function updateUsbc() {
    var unitEl = $('c-unit');
    var unit = unitEl ? unitEl.value : 'mah';
    var capacity = nonNeg(readNum('c-capacity', 0));
    var voltage = nonNeg(readNum('c-voltage', 3.85));
    var charger = nonNeg(readNum('c-charger', 0));
    var effPct = Math.min(100, nonNeg(readNum('c-efficiency', 85)));

    var voltageField = $('c-voltage-field');
    if (voltageField) voltageField.classList.toggle('is-hidden', unit === 'wh');
    $('c-capacity-unit').textContent = unit === 'wh' ? 'Wh' : 'mAh';

    var wh = 0;
    var whDetail = '';
    if (unit === 'wh') {
      wh = capacity;
      whDetail = 'Entered directly in Wh';
    } else {
      wh = (capacity * voltage) / 1000;
      whDetail = fmtInt(capacity) + ' mAh × ' + fmtNum(voltage) + ' V';
    }

    var effW = charger * (effPct / 100);
    var hours = effW > 0 ? wh / effW : Infinity;

    $('c-time').textContent = isFinite(hours) ? fmtDuration(hours) : '—';
    $('c-wh').textContent = fmtNum(wh, 2) + ' Wh';
    $('c-wh-detail').textContent = whDetail;
    $('c-eff-w').textContent = fmtNum(effW, 2) + ' W';
    $('c-eff-detail').textContent = fmtNum(charger) + ' W × ' + fmtNum(effPct) + '% efficiency';

    var currentEl = $('c-current');
    var currentSub = $('c-current-sub');
    if (unit === 'mah' && voltage > 0 && effW > 0) {
      currentEl.textContent = fmtInt((effW * 1000) / voltage) + ' mA';
      if (currentSub) currentSub.textContent = 'at battery voltage';
    } else {
      currentEl.textContent = '—';
      if (currentSub) currentSub.textContent = 'enter capacity in mAh to see current';
    }

    var breakdownEl = $('c-breakdown');
    if (effW <= 0) {
      breakdownEl.textContent = 'Enter a charger output above 0 W to estimate charging time.';
    } else if (wh <= 0) {
      breakdownEl.textContent = 'Enter a battery capacity above 0 to estimate charging time.';
    } else {
      breakdownEl.textContent =
        fmtNum(wh, 2) + ' Wh ÷ ' + fmtNum(effW, 2) + ' W = ' + fmtNum(hours, 2) + ' hours';
    }
  }

  /* ---------- 3. Korea Trip Daily Budget ---------- */

  var KRW_REFERENCE_AMOUNTS = [10000, 50000, 100000, 500000, 1000000];

  function updateBudget() {
    var days = nonNeg(readNum('b-days', 0));
    var nights = nonNeg(readNum('b-nights', 0));
    var food = nonNeg(readNum('b-food', 0));
    var transport = nonNeg(readNum('b-transport', 0));
    var admission = nonNeg(readNum('b-admission', 0));
    var misc = nonNeg(readNum('b-misc', 0));
    var lodging = nonNeg(readNum('b-lodging', 0));
    var rate = readNum('b-rate', 1400);
    if (!isFinite(rate) || rate < 0) rate = 0;

    var foodTotal = food * days;
    var transportTotal = transport * days;
    var admissionTotal = admission * days;
    var miscTotal = misc * days;
    var lodgingTotal = lodging * nights;

    var totalKrw = foodTotal + transportTotal + admissionTotal + miscTotal + lodgingTotal;
    var toUsd = function (krw) { return rate > 0 ? krw / rate : 0; };

    var perDayKrw = days > 0 ? totalKrw / days : 0;
    var lodgingShare = totalKrw > 0 ? (lodgingTotal / totalKrw) * 100 : 0;

    $('b-total-usd').textContent = fmtUSD(toUsd(totalKrw), 2);
    $('b-total-krw-sub').textContent = '≈ ' + fmtKrw(totalKrw);
    $('b-total-krw').textContent = fmtKrw(totalKrw);
    $('b-perday-krw').textContent = fmtKrw(perDayKrw);
    $('b-perday-usd').textContent = '≈ ' + fmtUSD(toUsd(perDayKrw), 2);
    $('b-lodging-share').textContent = Math.round(lodgingShare) + '%';
    $('b-nights-note').textContent = fmtNum(nights, 1) + (nights === 1 ? ' night' : ' nights');

    $('b-row-food').textContent = fmtKrw(foodTotal);
    $('b-row-food-usd').textContent = fmtUSD(toUsd(foodTotal), 2);
    $('b-row-transport').textContent = fmtKrw(transportTotal);
    $('b-row-transport-usd').textContent = fmtUSD(toUsd(transportTotal), 2);
    $('b-row-admission').textContent = fmtKrw(admissionTotal);
    $('b-row-admission-usd').textContent = fmtUSD(toUsd(admissionTotal), 2);
    $('b-row-misc').textContent = fmtKrw(miscTotal);
    $('b-row-misc-usd').textContent = fmtUSD(toUsd(miscTotal), 2);
    $('b-row-lodging').textContent = fmtKrw(lodgingTotal);
    $('b-row-lodging-usd').textContent = fmtUSD(toUsd(lodgingTotal), 2);
    $('b-row-lodging-label').textContent = 'Lodging (' + fmtNum(nights, 1) + (nights === 1 ? ' night)' : ' nights)');
    $('b-row-total').textContent = fmtKrw(totalKrw);
    $('b-row-total-usd').textContent = fmtUSD(toUsd(totalKrw), 2);

    var convBody = $('b-conv-body');
    if (convBody) {
      convBody.textContent = '';
      KRW_REFERENCE_AMOUNTS.forEach(function (amt) {
        var tr = document.createElement('tr');
        var th = document.createElement('th');
        th.scope = 'row';
        th.textContent = fmtKrw(amt);
        var td = document.createElement('td');
        td.className = 'num';
        td.textContent = fmtUSD(toUsd(amt), 2);
        tr.appendChild(th);
        tr.appendChild(td);
        convBody.appendChild(tr);
      });
    }

    var rateNote = $('b-rate-note');
    if (rateNote) rateNote.textContent = fmtNum(rate, 2);
  }

  /* ---------- 4. Smart Discount & Unit Price ---------- */

  var UNITS = {
    g:       { dim: 'weight', factor: 1,              short: 'g',      label: 'g' },
    kg:      { dim: 'weight', factor: 1000,           short: 'kg',     label: 'kg' },
    oz:      { dim: 'weight', factor: 28.349523125,   short: 'oz',     label: 'oz' },
    lb:      { dim: 'weight', factor: 453.59237,      short: 'lb',     label: 'lb' },
    ml:      { dim: 'volume', factor: 1,              short: 'mL',     label: 'mL' },
    l:       { dim: 'volume', factor: 1000,           short: 'L',      label: 'L' },
    floz:    { dim: 'volume', factor: 29.5735295625,  short: 'fl oz',  label: 'fl oz' },
    pcs:     { dim: 'count',  factor: 1,              short: 'piece',  label: 'pieces' },
    sheets:  { dim: 'count',  factor: 1,              short: 'sheet',  label: 'sheets' },
    rolls:   { dim: 'count',  factor: 1,              short: 'roll',   label: 'rolls' },
    tablets: { dim: 'count',  factor: 1,              short: 'tablet', label: 'capsules / tablets' }
  };

  function readProduct(prefix) {
    var price = nonNeg(readNum(prefix + '-price', 0));
    var qty = nonNeg(readNum(prefix + '-qty', 0));
    var unitEl = $(prefix + '-unit');
    var unitKey = unitEl && UNITS[unitEl.value] ? unitEl.value : 'pcs';
    var unit = UNITS[unitKey];
    var baseQty = qty * unit.factor; // grams, mL, or items
    var valid = price > 0 && baseQty > 0;
    var perBase = valid ? price / baseQty : NaN;
    return {
      price: price,
      qty: qty,
      unitKey: unitKey,
      unit: unit,
      baseQty: baseQty,
      valid: valid,
      perBase: perBase
    };
  }

  function unitPriceTexts(p) {
    if (!p.valid) {
      return { primary: '—', sub: 'Enter a price and a size above 0' };
    }
    var perBase = p.perBase;
    if (p.unit.dim === 'weight') {
      var per100g = perBase * 100;
      var perOz = perBase * 28.349523125;
      var perKg = perBase * 1000;
      return {
        primary: fmtUSD(per100g) + ' per 100 g',
        sub: fmtUSD(perOz) + ' per oz · ' + fmtUSD(perKg) + ' per kg',
        compareBase: per100g,
        compareLabel: 'per 100 g'
      };
    }
    if (p.unit.dim === 'volume') {
      var perL = perBase * 1000;
      var perFlOz = perBase * 29.5735295625;
      var perMl = perBase;
      return {
        primary: fmtUSD(perL) + ' per L',
        sub: fmtUSD(perFlOz) + ' per fl oz · ' + fmtUSD(perMl, 4) + ' per mL',
        compareBase: perL,
        compareLabel: 'per L'
      };
    }
    // count
    var perItem = perBase;
    return {
      primary: fmtUSD(perItem) + ' per ' + p.unit.short,
      sub: fmtUSD(p.price) + ' for ' + fmtNum(p.qty, 2) + ' ' + (p.qty === 1 ? p.unit.short : p.unit.label),
      compareBase: perItem,
      compareLabel: 'per ' + p.unit.short
    };
  }

  function updateUnitPrice() {
    var a = readProduct('u-a');
    var b = readProduct('u-b');
    var ta = unitPriceTexts(a);
    var tb = unitPriceTexts(b);

    $('u-a-summary').textContent = a.valid ? fmtUSD(a.price) + ' for ' + fmtNum(a.qty, 2) + ' ' + a.unit.label
                                           : 'Product A';
    $('u-b-summary').textContent = b.valid ? fmtUSD(b.price) + ' for ' + fmtNum(b.qty, 2) + ' ' + b.unit.label
                                           : 'Product B';
    $('u-a-unit-price').textContent = ta.primary;
    $('u-a-unit-sub').textContent = ta.sub;
    $('u-b-unit-price').textContent = tb.primary;
    $('u-b-unit-sub').textContent = tb.sub;

    var cardA = $('u-card-a');
    var cardB = $('u-card-b');
    var verdict = $('u-verdict');
    cardA.classList.remove('is-winner');
    cardB.classList.remove('is-winner');
    verdict.classList.remove('is-warning');

    if (!a.valid || !b.valid) {
      verdict.textContent = 'Enter a price and a size for both products to compare their value.';
      verdict.classList.add('is-warning');
      return;
    }

    if (a.unit.dim !== b.unit.dim) {
      verdict.textContent = 'These units measure different things (weight, volume or count). Pick units from the same category to compare fairly.';
      verdict.classList.add('is-warning');
      return;
    }

    var va = ta.compareBase;
    var vb = tb.compareBase;
    var label = ta.compareLabel;

    if (Math.abs(va - vb) < 1e-12) {
      cardA.classList.add('is-winner');
      cardB.classList.add('is-winner');
      verdict.textContent = 'Both products cost the same ' + fmtUSD(va) + ' ' + label + '.';
      return;
    }

    var aCheaper = va < vb;
    var cheaper = Math.min(va, vb);
    var pricier = Math.max(va, vb);
    var diffPct = ((pricier - cheaper) / pricier) * 100;
    var winnerCard = aCheaper ? cardA : cardB;
    winnerCard.classList.add('is-winner');

    var pctText = diffPct < 0.1 ? 'under 0.1' : diffPct.toFixed(1);
    verdict.textContent =
      'Product ' + (aCheaper ? 'A' : 'B') + ' is the better value — about ' + pctText +
      '% cheaper ' + label + ' (' + fmtUSD(cheaper) + ' vs ' + fmtUSD(pricier) + ').';
  }

  function updateDiscount() {
    var price = nonNeg(readNum('d-price', 0));
    var discount = Math.min(100, nonNeg(readNum('d-discount', 0)));
    var tax = nonNeg(readNum('d-tax', 0));

    var discountAmt = (price * discount) / 100;
    var subtotal = price - discountAmt;
    var taxAmt = (subtotal * tax) / 100;
    var finalPrice = subtotal + taxAmt;

    $('d-final').textContent = fmtUSD(finalPrice);
    $('d-saved').textContent = fmtUSD(discountAmt);
    $('d-saved-pct').textContent = fmtNum(discount) + '% off';
    $('d-subtotal').textContent = fmtUSD(subtotal);
    $('d-discount-amount').textContent = '−' + fmtUSD(discountAmt);
    $('d-tax-amount-wrap').textContent = fmtUSD(taxAmt);
    $('d-tax-rate-note').textContent = fmtNum(tax) + '% of ' + fmtUSD(subtotal);

    updateUnitPrice();
  }

  /* ---------- Wire up everything ---------- */

  function bind(formId, handler) {
    var form = $(formId);
    if (!form) return;
    form.addEventListener('input', handler);
    form.addEventListener('change', handler);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
  }

  bind('form-electricity', updateElectricity);
  bind('form-usbc', updateUsbc);
  bind('form-budget', updateBudget);
  bind('form-discount', updateDiscount);

  // Trip length -> sensible default for nights (days − 1); nights stays editable.
  var daysEl = $('b-days');
  var nightsEl = $('b-nights');
  if (daysEl && nightsEl) {
    daysEl.addEventListener('input', function () {
      var d = parseFloat(daysEl.value);
      if (isFinite(d) && d >= 0) {
        nightsEl.value = String(Math.max(Math.round(d) - 1, 0));
        updateBudget();
      }
    });
  }

  var yearEl = $('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Initial render (pre-filled examples show live numbers immediately).
  updateElectricity();
  updateUsbc();
  updateBudget();
  updateDiscount();
})();
