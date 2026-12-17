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

  /* ---------- 5. AI Subscription & Tool Cost ---------- */

  /* US list prices, read from each provider's own pricing page on 17 Dec 2026.
     monthly = USD per month; annualYear = USD for a full year when the plan
     offers yearly billing; annualUnknown = yearly billing exists but the exact
     price is not published on the page we read. */
  var AI_GROUPS = [
    { key: 'chat',   label: 'Chat, writing & research' },
    { key: 'visual', label: 'Images, design & video' },
    { key: 'code',   label: 'Coding' }
  ];

  var AI_TOOLS = [
    { id: 'chatgpt-go',        group: 'chat',   family: 'chatgpt',    rank: 1, assistant: true,
      name: 'ChatGPT Go',                    monthly: 8,    annualYear: null },
    { id: 'chatgpt-plus',      group: 'chat',   family: 'chatgpt',    rank: 2, assistant: true,
      name: 'ChatGPT Plus',                  monthly: 20,   annualYear: null },
    { id: 'chatgpt-pro',       group: 'chat',   family: 'chatgpt',    rank: 3, assistant: true, from: true,
      name: 'ChatGPT Pro',                   monthly: 100,  annualYear: null },
    { id: 'claude-pro',        group: 'chat',   family: 'claude',     rank: 1, assistant: true,
      name: 'Claude Pro',                    monthly: 20,   annualYear: 200 },
    { id: 'claude-max',        group: 'chat',   family: 'claude',     rank: 2, assistant: true,
      name: 'Claude Max',                    monthly: 100,  annualYear: null },
    { id: 'google-plus',       group: 'chat',   family: 'google',     rank: 1, assistant: true, annualUnknown: true,
      name: 'Google AI Plus',                monthly: 4.99, annualYear: null },
    { id: 'google-pro',        group: 'chat',   family: 'google',     rank: 2, assistant: true, annualUnknown: true,
      name: 'Google AI Pro (Gemini)',        monthly: 19.99, annualYear: null },
    { id: 'perplexity-pro',    group: 'chat',   family: 'perplexity', rank: 1, assistant: true,
      name: 'Perplexity Pro',                monthly: 20,   annualYear: 200 },
    { id: 'm365-premium',      group: 'chat',   family: 'm365',       rank: 1, assistant: true,
      name: 'Microsoft 365 Premium (Copilot)', monthly: 19.99, annualYear: 199.99 },

    { id: 'mj-basic',          group: 'visual', family: 'midjourney', rank: 1,
      name: 'Midjourney Basic',              monthly: 10,   annualYear: 96 },
    { id: 'mj-standard',       group: 'visual', family: 'midjourney', rank: 2,
      name: 'Midjourney Standard',           monthly: 30,   annualYear: 288 },
    { id: 'canva-pro',         group: 'visual', family: 'canva',      rank: 1,
      name: 'Canva Pro',                     monthly: 18,   annualYear: 144 },
    { id: 'runway-standard',   group: 'visual', family: 'runway',     rank: 1,
      name: 'Runway Standard',               monthly: 15,   annualYear: 144 },

    { id: 'grokbuild-plus',    group: 'code',   family: 'grokbuild',  rank: 1,
      name: 'Grok Build (Cursor) Plus',      monthly: 8,    annualYear: 80 },
    { id: 'grokbuild-premium', group: 'code',   family: 'grokbuild',  rank: 2,
      name: 'Grok Build (Cursor) Premium',   monthly: 30,   annualYear: 300 }
  ];

  var AI_PURPOSES = {
    writing: {
      label: 'writing and research',
      note: 'Free-plan limits are simplified from each provider\u2019s own plan pages. Paid prices are the cheapest individual paid tier, in USD before tax, checked 17 December 2026.',
      rows: [
        { tool: 'ChatGPT',
          free: 'Unlimited text chats with GPT-6; limited uploads, images, voice and deep research',
          paid: 'Go $8 - Plus $20 - Pro $100+',
          strong: 'Best all-rounder: drafting, editing, images, voice and Codex on one account',
          watch: 'Advanced models have usage caps; Plus has no annual discount' },
        { tool: 'Claude',
          free: 'Limited chats every 5 hours and every week',
          paid: 'Pro $20 (or $200 a year)',
          strong: 'Long documents, careful prose, projects and Claude Code',
          watch: 'The 5-hour and weekly caps arrive quickly with heavy use' },
        { tool: 'Google AI Pro',
          free: 'Gemini app with image editing, Deep Research, 15 GB storage',
          paid: 'Plus $4.99 - Pro $19.99',
          strong: 'Bundle value: 5 TB storage, Gemini inside Docs and Gmail, YouTube Premium Lite in some countries',
          watch: 'The top Gemini 4 Carbon model is reserved for Ultra ($99.99+)' },
        { tool: 'Perplexity',
          free: 'Cited web search with the basic models',
          paid: 'Pro $20 (about $17 a month yearly)',
          strong: 'Answers with sources, and a choice of GPT, Claude and Gemini models',
          watch: 'Research-first: less useful for long documents or creative drafting' }
      ]
    },
    coding: {
      label: 'coding and building',
      note: 'Cursor is now sold as Grok Build through The X Subscription; existing Cursor Pro subscribers keep their $20 plan. Prices in USD before tax, checked 17 December 2026.',
      rows: [
        { tool: 'Grok Build (Cursor)',
          free: 'Limited chat and agent requests in the editor',
          paid: 'Plus $8 - Premium $30 - Super $100',
          strong: 'Agent inside the editor with tab completion, cloud agents and automations',
          watch: 'Claude, GPT and Gemini models are billed separately at API price' },
        { tool: 'Claude Pro',
          free: 'Limited chats every 5 hours and every week',
          paid: '$20 ($200 a year)',
          strong: 'Claude Code for reading a codebase and multi-step edits',
          watch: 'Shares its usage caps with chat, so a long coding day eats them' },
        { tool: 'ChatGPT Plus',
          free: 'Limited Codex access on desktop',
          paid: '$20 (Pro from $100)',
          strong: 'Codex in the web, CLI and IDE, plus a general assistant in the same plan',
          watch: 'Codex limits are weekly; heavy agent use pushes you to Pro' },
        { tool: 'Google AI Pro',
          free: 'Gemini app and AI Studio with limited requests',
          paid: '$19.99',
          strong: 'Expanded Antigravity limits and a large storage bundle for the price',
          watch: 'Entry rate limits in Antigravity; top coding model only on Ultra' }
      ]
    },
    visual: {
      label: 'images, design and video',
      note: 'Image and video plans sell GPU time or credits, not a fixed number of files, so the monthly allowance is an estimate. Prices in USD before tax, checked 17 December 2026.',
      rows: [
        { tool: 'Midjourney',
          free: 'No free plan',
          paid: 'Basic $10 - Standard $30 - Pro $60',
          strong: 'The most distinctive images, and short video on the same subscription',
          watch: 'Basic has no unlimited mode and no private images; Pro adds both' },
        { tool: 'Canva Pro',
          free: '5 GB storage and a small monthly AI allowance',
          paid: '$18 ($144 a year)',
          strong: 'Templates, brand kits and social or print layouts without a design degree',
          watch: 'AI generations are capped; it is design-first, not prompt-first' },
        { tool: 'Runway',
          free: '125 one-time credits (about 10 seconds of Gen-4.5 video)',
          paid: 'Standard $15 - Pro $35',
          strong: 'Video from text or images, with many models in one place',
          watch: 'Video burns credits fast (12 per second on Gen-4.5); no monthly free credits' },
        { tool: 'Google AI Pro',
          free: 'Image generation and editing in the Gemini app',
          paid: '$19.99',
          strong: 'Strong image editing plus 1,000 Flow credits for video scenes',
          watch: 'Flow credits are shared across the plan and run out on long projects' }
      ]
    },
    free: {
      label: 'starting free',
      note: 'Every tool here has a usable free tier. The catching point is usually limits, not features: you get the same models with smaller quotas. Checked 17 December 2026.',
      rows: [
        { tool: 'ChatGPT Free',
          free: 'Unlimited text chats with GPT-6; limited uploads, images, voice, deep research and Codex',
          paid: 'Go $8 - Plus $20',
          strong: 'Best free general assistant: text, images and voice in one place',
          watch: 'The advanced models and agentic actions need a paid plan' },
        { tool: 'Claude Free',
          free: 'Limited usage every 5 hours and every week, with web search and files',
          paid: 'Pro $20',
          strong: 'Careful long-form writing and document reading',
          watch: 'Limits reset on a clock, so a busy morning can end the day' },
        { tool: 'Gemini Free',
          free: 'Gemini app, image generation and editing, Deep Research, 15 GB storage',
          paid: 'AI Plus $4.99',
          strong: 'The most generous free bundle, already inside Gmail and Docs',
          watch: 'Highest usage limits and Flow video credits are paid' },
        { tool: 'Perplexity Free',
          free: 'Cited search answers with basic models',
          paid: 'Pro $20',
          strong: 'Fast, sourced answers when you need a reference, not a draft',
          watch: 'Model choice and deeper research modes are paid' },
        { tool: 'Canva Free',
          free: '5 GB storage and up to 20 AI uses a month',
          paid: 'Pro $18',
          strong: 'Real design templates you can export without paying',
          watch: 'Premium elements and the brand kit are locked' },
        { tool: 'Runway Free',
          free: '125 one-time credits',
          paid: 'Standard $15',
          strong: 'Try several video models before paying anything',
          watch: 'The credits never refill; watermarks and limits apply on free output' }
      ]
    }
  };

  var aiPurpose = 'writing';

  var AI_FAMILY_LABELS = {
    chatgpt: 'ChatGPT',
    claude: 'Claude',
    google: 'Google Gemini',
    perplexity: 'Perplexity',
    m365: 'Microsoft Copilot'
  };

  function fmtMoney(v) {
    if (!isFinite(v)) return '—';
    return fmtUSD(v, 2).replace(/\.00$/, '');
  }

  function aiToolById(id) {
    for (var i = 0; i < AI_TOOLS.length; i++) {
      if (AI_TOOLS[i].id === id) return AI_TOOLS[i];
    }
    return null;
  }

  function aiPriceLabel(t) {
    var s = (t.from ? 'From ' : '') + fmtMoney(t.monthly) + '/mo';
    if (t.annualYear) s += ' · ' + fmtMoney(t.annualYear) + '/yr';
    else if (t.annualUnknown) s += ' · yearly plan available';
    return s;
  }

  function buildAiChecklist() {
    var wrap = $('ai-sub-groups');
    if (!wrap) return;
    AI_GROUPS.forEach(function (g) {
      var fs = document.createElement('fieldset');
      fs.className = 'check-group';

      var legend = document.createElement('legend');
      legend.textContent = g.label;
      fs.appendChild(legend);

      var list = document.createElement('div');
      list.className = 'check-list';

      AI_TOOLS.forEach(function (t) {
        if (t.group !== g.key) return;
        var label = document.createElement('label');
        label.className = 'check';

        var input = document.createElement('input');
        input.type = 'checkbox';
        input.name = 'ai-sub';
        input.id = 'ai-' + t.id;
        input.value = t.id;

        var text = document.createElement('span');
        text.className = 'check-text';
        var name = document.createElement('span');
        name.className = 'check-name';
        name.textContent = t.name;
        var price = document.createElement('span');
        price.className = 'check-price';
        price.textContent = aiPriceLabel(t);
        text.appendChild(name);
        text.appendChild(price);

        label.appendChild(input);
        label.appendChild(text);
        list.appendChild(label);
      });

      fs.appendChild(list);
      wrap.appendChild(fs);
    });
  }

  function selectedAiTools() {
    var inputs = document.querySelectorAll('input[name="ai-sub"]');
    var out = [];
    Array.prototype.forEach.call(inputs, function (el) {
      if (!el.checked) return;
      var t = aiToolById(el.value);
      if (t) out.push(t);
      var label = el.parentNode;
      if (label) label.classList.add('is-on');
    });
    Array.prototype.forEach.call(inputs, function (el) {
      if (el.checked) return;
      var label = el.parentNode;
      if (label) label.classList.remove('is-on');
    });
    return out;
  }

  function aiSavingsTips(selected, monthlyTotal) {
    var tips = [];

    // One plan that already contains another the user also ticked.
    var byFamily = {};
    selected.forEach(function (t) {
      if (!t.family) return;
      if (!byFamily[t.family]) byFamily[t.family] = [];
      byFamily[t.family].push(t);
    });
    Object.keys(byFamily).forEach(function (f) {
      var arr = byFamily[f].slice().sort(function (a, b) { return a.rank - b.rank; });
      if (arr.length < 2) return;
      var top = arr[arr.length - 1];
      var lower = arr.slice(0, arr.length - 1);
      var saveMonth = lower.reduce(function (s, t) { return s + t.monthly; }, 0);
      tips.push(top.name + ' already includes what ' +
        lower.map(function (t) { return t.name; }).join(' and ') +
        ' gives you — dropping ' + (lower.length > 1 ? 'them' : 'it') + ' saves ' +
        fmtMoney(saveMonth) + ' a month (' + fmtMoney(saveMonth * 12) + ' a year).');
    });

    // Several general assistants at once.
    var assistantFams = {};
    var assistSpend = 0;
    selected.forEach(function (t) {
      if (!t.assistant) return;
      assistSpend += t.monthly;
      if (!assistantFams[t.family]) assistantFams[t.family] = t;
    });
    var assistantFamsKeys = Object.keys(assistantFams);
    if (assistantFamsKeys.length >= 2) {
      tips.push('You pay ' + fmtMoney(assistSpend) + '/mo for ' + assistantFamsKeys.length +
        ' general assistants (' + assistantFamsKeys.map(function (f) { return AI_FAMILY_LABELS[f] || assistantFams[f].name; }).join(', ') +
        '). Everyday drafting, summaries and quick questions work on any one of them — keep one paid assistant and use the free tiers of the rest.');
    }

    // Two generation tools doing the same visual job.
    var hasMj = selected.some(function (t) { return t.family === 'midjourney'; });
    var hasRunway = selected.some(function (t) { return t.family === 'runway'; });
    if (hasMj && hasRunway) {
      tips.push('Midjourney and Runway both make images and short video. If stills are the point, one of them is enough; keep Runway only when video is the actual work.');
    }

    if (monthlyTotal >= 100 && selected.length >= 3) {
      tips.push('At ' + fmtMoney(monthlyTotal) + '/mo you are in power-user territory. A single top tier (ChatGPT Pro or Claude Max, $100) plus free tiers often replaces three $20 plans — worth it only if one tool is really your main workspace.');
    }

    if (!selected.length) {
      tips.push('Tick the subscriptions you pay for — we will point out overlaps, then show what yearly billing would save.');
    } else if (!tips.length) {
      tips.push('No tool in this stack duplicates another. Check the yearly option column: on most plans that offer it, paying once a year is cheaper.');
    }

    return tips;
  }

  function updateAiCost() {
    if (!$('ai-monthly')) return;

    var selected = selectedAiTools();
    var peopleRaw = readNum('ai-people', 1);
    var people = isFinite(peopleRaw) ? Math.floor(peopleRaw) : 1;
    if (people < 1) people = 1;
    if (people > 6) people = 6;

    var monthly = 0;
    var bestYearly = 0;
    var hasYearly = false;
    var yearlyNames = [];

    selected.forEach(function (t) {
      monthly += t.monthly;
      if (t.annualYear) {
        hasYearly = true;
        bestYearly += t.annualYear;
        yearlyNames.push(t.name);
      } else {
        bestYearly += t.monthly * 12;
      }
    });

    var yearly = monthly * 12;
    var saving = yearly - bestYearly;
    var perDay = yearly / 365;

    $('ai-monthly').textContent = fmtMoney(monthly);
    $('ai-yearly').textContent = fmtMoney(yearly);
    $('ai-yearly-note').textContent = selected.length
      ? selected.length + (selected.length === 1 ? ' plan, billed monthly' : ' plans, billed monthly')
      : 'billed monthly';
    $('ai-daily').textContent = perDay > 0 ? fmtUSD(perDay, 2) : '$0';
    $('ai-perperson').textContent = fmtMoney(monthly / people);
    $('ai-perperson-note').textContent = people > 1 ? 'split ' + people + ' ways' : 'just you';

    var callout = $('ai-annual-callout');
    if (callout) {
      if (hasYearly && saving >= 0.5) {
        callout.hidden = false;
        $('ai-annual-saving').textContent = fmtMoney(saving);
        $('ai-annual-detail').textContent =
          'a year · ' + yearlyNames.join(', ') + (yearlyNames.length === 1 ? ' offers' : ' offer') + ' yearly billing';
      } else {
        callout.hidden = true;
      }
    }

    var picksWrap = $('ai-picks-wrap');
    var picksBody = $('ai-picks-body');
    if (picksWrap && picksBody) {
      picksBody.textContent = '';
      if (selected.length) {
        selected.forEach(function (t) {
          var tr = document.createElement('tr');
          var th = document.createElement('th');
          th.scope = 'row';
          th.textContent = t.name;
          var m = document.createElement('td');
          m.className = 'num';
          m.textContent = fmtMoney(t.monthly);
          var y = document.createElement('td');
          y.className = 'num';
          y.textContent = t.annualYear ? fmtMoney(t.annualYear) + '/yr'
            : (t.annualUnknown ? 'yearly plan' : '—');
          tr.appendChild(th);
          tr.appendChild(m);
          tr.appendChild(y);
          picksBody.appendChild(tr);
        });

        var totalRow = document.createElement('tr');
        totalRow.className = 'total-row';
        var totalHead = document.createElement('th');
        totalHead.scope = 'row';
        totalHead.textContent = 'Total';
        var totalMonth = document.createElement('td');
        totalMonth.className = 'num';
        totalMonth.textContent = fmtMoney(monthly);
        var totalYear = document.createElement('td');
        totalYear.className = 'num';
        totalYear.textContent = hasYearly ? fmtMoney(bestYearly) + '/yr' : '—';
        totalRow.appendChild(totalHead);
        totalRow.appendChild(totalMonth);
        totalRow.appendChild(totalYear);
        picksBody.appendChild(totalRow);
      }
      picksWrap.hidden = !selected.length;
    }

    var tipsEl = $('ai-tips');
    if (tipsEl) {
      tipsEl.textContent = '';
      aiSavingsTips(selected, monthly).forEach(function (text) {
        var li = document.createElement('li');
        li.textContent = text;
        tipsEl.appendChild(li);
      });
    }
  }

  function renderAiPurpose() {
    var data = AI_PURPOSES[aiPurpose];
    var body = $('ai-purpose-body');
    if (!data || !body) return;

    body.textContent = '';
    data.rows.forEach(function (r) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = r.tool;
      tr.appendChild(th);

      var free = document.createElement('td');
      free.setAttribute('data-label', 'Free plan');
      free.textContent = r.free;
      tr.appendChild(free);

      var paid = document.createElement('td');
      paid.className = 'num';
      paid.setAttribute('data-label', 'Paid from');
      paid.textContent = r.paid;
      tr.appendChild(paid);

      var strong = document.createElement('td');
      strong.setAttribute('data-label', 'Strong at');
      strong.textContent = r.strong;
      tr.appendChild(strong);

      var watch = document.createElement('td');
      watch.setAttribute('data-label', 'Watch out');
      watch.textContent = r.watch;
      tr.appendChild(watch);

      body.appendChild(tr);
    });

    var caption = $('ai-purpose-caption');
    if (caption) caption.textContent = 'AI tools compared for ' + data.label;
    var note = $('ai-purpose-note');
    if (note) note.textContent = data.note;

    Array.prototype.forEach.call(document.querySelectorAll('#ai-purpose-chips .chip'), function (chip) {
      chip.setAttribute('aria-pressed', chip.getAttribute('data-purpose') === aiPurpose ? 'true' : 'false');
    });
  }

  function initAi() {
    buildAiChecklist();
    var chips = $('ai-purpose-chips');
    if (chips) {
      chips.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.chip') : null;
        if (!btn) return;
        var p = btn.getAttribute('data-purpose');
        if (!p || !AI_PURPOSES[p]) return;
        aiPurpose = p;
        renderAiPurpose();
      });
    }
    renderAiPurpose();
    updateAiCost();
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
  bind('form-ai', updateAiCost);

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
  initAi();
})();
