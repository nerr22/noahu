/**
 * Projects: a stack of files plus a map.
 *
 * All project content lives in projects.html (one <article class="pj-item"> per
 * project, one <section class="pj-area"> per area intro). This script turns the
 * articles into a stack of overlapping files you can open in place, and builds
 * a small constellation map beside it. Without JS the page is a plain list.
 *
 * To add a project:
 *   1. Add <article class="pj-item" id="…" data-area="…" data-viz="…"> to
 *      projects.html. data-viz picks one of the visuals in VIZ below.
 *   2. Give it a spot on the map in POS (600 × 760 field).
 *   3. Optionally connect it to others in LINKS.
 *   4. Slot it into ORDER (newest first) so the stack stays chronological.
 */
(function () {
  'use strict';

  var root = document.querySelector('[data-pj]');
  if (!root) return;

  // light = on the page (map), dark = inside the dark visual boxes
  var AREAS = {
    health: { name: 'Digital Health', light: '#3c5c46', dark: '#8fc29e' },
    ai:     { name: 'AI',             light: '#3d5672', dark: '#8fb0d8' },
    nlp:    { name: 'NLP',            light: '#6b4a6b', dark: '#c9a3c9' },
    bio:    { name: 'Life Sciences',  light: '#8a4f2f', dark: '#e0a37c' },
    side:   { name: 'Side Quests',    light: '#5a5c4a', dark: '#c8c79a' }
  };

  // where each area's name sits on the map (same 600 × 760 field as POS)
  var AREA_LABELS = {
    health: [40, 75],
    ai:     [425, 62],
    nlp:    [530, 250],
    bio:    [40, 650],
    side:   [395, 720]
  };

  var POS = {
    'actually-health':     [150, 140],
    'wearables':           [300, 210],
    'hallucination-probe': [470, 120],
    'world-model-coherence': [335, 95],
    'igpu-inference':      [425, 215],
    'booksum':             [505, 300],
    'heuristic-tagging':   [360, 365],
    'domain-adapted-lms':  [480, 455],
    'ehr-imputation':      [185, 405],
    'abyssinia':           [105, 575],
    'hypergraph':          [305, 565],
    'wotcher':             [330, 475],
    'surf':                [480, 655]
  };
  var FW = 600, FH = 760;

  // [project, project, the thread they share]
  var LINKS = [
    ['actually-health', 'wearables', 'continuous signals'],
    ['actually-health', 'ehr-imputation', 'longitudinal patient data'],
    ['actually-health', 'domain-adapted-lms', 'patient language'],
    ['actually-health', 'heuristic-tagging', 'clinical NER'],
    ['heuristic-tagging', 'domain-adapted-lms', 'labeling pipeline'],
    ['domain-adapted-lms', 'hallucination-probe', 'language models'],
    ['booksum', 'hallucination-probe', 'LLMs'],
    ['igpu-inference', 'hallucination-probe', 'running models locally'],
    ['igpu-inference', 'booksum', 'local LLMs'],
    ['world-model-coherence', 'hallucination-probe', 'internals'],
    ['world-model-coherence', 'actually-health', 'clinical reasoning'],
    ['world-model-coherence', 'domain-adapted-lms', 'patient language'],
    ['hypergraph', 'abyssinia', 'therapeutics'],
    ['wotcher', 'hypergraph', 'repurposing'],
    ['wotcher', 'abyssinia', 'CNS'],
    ['wotcher', 'world-model-coherence', 'trusting LLM judgment'],
    ['hypergraph', 'domain-adapted-lms', 'biomedical embeddings'],
    ['ehr-imputation', 'wearables', 'biomarkers'],
    ['surf', 'wearables', 'time-series sensing']
  ];

  // Stack order, newest first. The HTML stays grouped by area so the no-JS
  // page still reads by section; anything not listed falls to the bottom.
  var ORDER = [
    'igpu-inference',
    'wotcher',
    'actually-health',
    'world-model-coherence',
    'hallucination-probe',
    'hypergraph',
    'booksum',
    'wearables',
    'domain-adapted-lms',
    'heuristic-tagging',
    'ehr-imputation',
    'abyssinia',
    'surf'
  ];

  // Placeholder file at the bottom of the stack; set to null to hide.
  var SOON = 'Commercial work, soon';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var INK = '#6d6f72';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');

  var layout = root.querySelector('.pj-layout');
  var main = root.querySelector('.pj-main');
  var filters = root.querySelector('.pj-filters');

  function el(tag, cls, parent) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(tag, cls, parent, t) {
    var n = el(tag, cls, parent);
    n.textContent = t;
    return n;
  }
  function svgEl(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function pct(v, of) { return (v / of * 100).toFixed(2) + '%'; }

  /* ── collect content ── */
  var projects = [].slice.call(root.querySelectorAll('.pj-item')).map(function (art) {
    var area = AREAS[art.dataset.area] ? art.dataset.area : 'side';
    var h2 = art.querySelector('h2');
    return {
      id: art.id, el: art, area: area, pos: POS[art.id] || null,
      title: h2 ? h2.textContent.trim() : art.id,
      viz: art.dataset.viz || ''
    };
  });
  function rank(p) { var i = ORDER.indexOf(p.id); return i < 0 ? ORDER.length : i; }
  projects.sort(function (a, b) { return rank(a) - rank(b); });
  var byId = {};
  projects.forEach(function (p) { byId[p.id] = p; });

  var areaEls = {};
  [].slice.call(root.querySelectorAll('.pj-area')).forEach(function (sec) {
    if (AREAS[sec.dataset.area]) areaEls[sec.dataset.area] = sec;
  });

  var links = LINKS.filter(function (l) {
    return byId[l[0]] && byId[l[1]] && byId[l[0]].pos && byId[l[1]].pos;
  });
  function isLinked(a, b) {
    return links.some(function (l) { return (l[0] === a && l[1] === b) || (l[1] === a && l[0] === b); });
  }

  // open: the open file (one at a time); layer: click counter for stacking
  var state = { open: {}, layer: 0, last: null, hover: null, area: null };

  /* ── filters + area intros ── */
  var blurbs = el('div', 'pj-blurbs');
  filters.insertAdjacentElement('afterend', blurbs);
  Object.keys(areaEls).forEach(function (k) { blurbs.appendChild(areaEls[k]); });

  var filterBtns = [{ key: null, name: 'All' }].concat(Object.keys(AREAS).map(function (k) {
    return { key: k, name: AREAS[k].name };
  })).filter(function (f) {
    return !f.key || projects.some(function (p) { return p.area === f.key; });
  }).map(function (f) {
    var b = text('button', null, filters, f.name);
    b.type = 'button';
    b.addEventListener('click', function () { state.area = f.key; render(); });
    return { key: f.key, el: b };
  });

  /* ── the stack ── */
  var list = el('ol', 'pj-list', main);
  var TABS = 4; // tab positions cycle across the top edge

  projects.forEach(function (p, i) {
    var li = el('li', 'pj-row', list);
    li.style.setProperty('--tab', String(i % TABS));

    var btn = el('button', 'pj-rowbtn', li);
    btn.type = 'button';
    btn.setAttribute('aria-controls', p.id);
    text('span', 'pj-ttl', btn, p.title);
    var arr = text('span', 'pj-arr', btn, '→');
    arr.setAttribute('aria-hidden', 'true');

    li.appendChild(p.el);
    p.vizEl = el('div', 'pj-viz');
    p.el.insertBefore(p.vizEl, p.el.firstChild);

    btn.addEventListener('click', function () { toggle(p.id); });
    btn.addEventListener('mouseenter', function () { if (canHover.matches) setHover(p.id); });
    btn.addEventListener('mouseleave', function () { setHover(null); });
    btn.addEventListener('focus', function () { setHover(p.id); });
    btn.addEventListener('blur', function () { setHover(null); });

    p.li = li;
    p.btn = btn;
  });

  if (SOON) {
    var soon = el('li', 'pj-row pj-soon', list);
    soon.style.setProperty('--tab', String(projects.length % TABS));
    text('span', 'pj-ttl', el('div', 'pj-rowbtn', soon), SOON);
  }

  /* ── the map ── */
  var mapPanel = el('aside', 'pj-mapwrap', layout);
  var map = el('div', 'pj-map', mapPanel);
  map.setAttribute('role', 'group');
  map.setAttribute('aria-label', 'Map of how the projects connect');
  var caption = el('p', 'pj-caption', mapPanel);
  caption.setAttribute('aria-hidden', 'true');

  var svg = svgEl('svg', { viewBox: '0 0 ' + FW + ' ' + FH, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, map);
  var edgeEls = links.map(function (l) {
    var a = byId[l[0]].pos, b = byId[l[1]].pos;
    return svgEl('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke', 'class': 'pj-edge' }, svg);
  });

  var areaLabelEls = {};
  Object.keys(AREA_LABELS).forEach(function (k) {
    if (!projects.some(function (p) { return p.area === k; })) return;
    var t = text('span', 'pj-arealbl', map, AREAS[k].name);
    t.setAttribute('aria-hidden', 'true');
    t.style.left = pct(AREA_LABELS[k][0], FW);
    t.style.top = pct(AREA_LABELS[k][1], FH);
    t.style.color = AREAS[k].light;
    areaLabelEls[k] = t;
  });

  var edgeLabelLayer = el('div', null, map);
  edgeLabelLayer.setAttribute('aria-hidden', 'true');

  projects.forEach(function (p, i) {
    if (!p.pos) return;
    var s = el('button', 'pj-star', map);
    s.type = 'button';
    s.setAttribute('aria-label', p.title);
    s.style.left = pct(p.pos[0], FW);
    s.style.top = pct(p.pos[1], FH);
    s.style.setProperty('--c', AREAS[p.area].light);
    s.style.animationDelay = (i * 0.7).toFixed(1) + 's';
    s.innerHTML = '<span class="pj-hit" aria-hidden="true"><span class="pj-ring"></span><span class="pj-core"></span></span>';
    s.addEventListener('click', function () { openFromMap(p.id); });
    s.addEventListener('mouseenter', function () { setHover(p.id); });
    s.addEventListener('mouseleave', function () { setHover(null); });
    s.addEventListener('focus', function () { setHover(p.id); });
    s.addEventListener('blur', function () { setHover(null); });
    p.star = s;
  });

  /* ── behaviour ── */
  function setHover(id) {
    if (state.hover === id) return;
    state.hover = id;
    renderMap();
  }

  function toggle(id) {
    if (state.open[id]) {
      delete state.open[id];
      if (state.last === id) state.last = null;
    } else {
      open(id);
    }
    syncHash();
    render();
    // closing a file above this one shifts it up; keep it in view
    if (state.open[id]) reveal(id);
  }

  function reveal(id) {
    var r = byId[id].li.getBoundingClientRect();
    var top = window.matchMedia('(max-width: 860px)').matches ? 64 : 0; // sticky mobile nav
    if (r.top < top || r.top > window.innerHeight * 0.7) {
      byId[id].li.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    }
  }

  // one file open at a time: opening a file closes the rest
  function open(id) {
    state.layer += 1;
    state.open = {};
    state.open[id] = state.layer;
    state.last = id;
  }

  function openFromMap(id) {
    open(id);
    state.area = null;
    syncHash();
    render();
    reveal(id);
  }

  function syncHash() {
    history.replaceState(null, '', state.last ? '#' + state.last : location.pathname + location.search);
  }

  function readHash() {
    var h = decodeURIComponent(location.hash.slice(1));
    if (byId[h]) { open(h); return true; }
    for (var k in areaEls) {
      if (areaEls[k].id === h) { state.area = k; return true; }
    }
    return false;
  }

  /* ── render ── */
  function drawViz(box, p) {
    box.innerHTML = vizSVG(p.viz, AREAS[p.area].dark, INK, p.title);
    box.hidden = !box.firstChild;
    var s = box.querySelector('svg');
    if (s && reduceMotion.matches && s.pauseAnimations) {
      s.pauseAnimations();
      s.setCurrentTime(3.6);
    }
  }

  function renderRows() {
    projects.forEach(function (p) {
      var layer = state.open[p.id];
      var wasOpen = p.li.classList.contains('is-open');
      p.li.classList.toggle('is-open', !!layer);
      p.li.classList.toggle('is-top', p.id === state.last);
      p.li.classList.toggle('is-dim', !!state.area && p.area !== state.area);
      p.li.style.zIndex = layer ? String(100 + layer) : '';
      p.btn.setAttribute('aria-expanded', String(!!layer));
      if (layer && !wasOpen) drawViz(p.vizEl, p);
      if (!layer && wasOpen) p.vizEl.innerHTML = '';
    });
  }

  function renderMap() {
    var focus = state.hover || state.last;
    projects.forEach(function (p) {
      if (!p.star) return;
      var lit = state.area ? p.area === state.area : (!focus || p.id === focus || isLinked(p.id, focus));
      p.star.classList.toggle('is-dim', !lit);
      p.star.classList.toggle('is-focus', p.id === focus);
      p.star.classList.toggle('is-open', !!state.open[p.id]);
    });
    edgeLabelLayer.innerHTML = '';
    links.forEach(function (l, i) {
      var on = state.area
        ? byId[l[0]].area === state.area && byId[l[1]].area === state.area
        : focus && (l[0] === focus || l[1] === focus);
      edgeEls[i].classList.toggle('is-on', !!on);
      if (on && l[2]) {
        var a = byId[l[0]].pos, b = byId[l[1]].pos;
        var t = text('span', 'pj-edgelbl', edgeLabelLayer, l[2]);
        t.style.left = pct((a[0] + b[0]) / 2, FW);
        t.style.top = pct((a[1] + b[1]) / 2, FH);
      }
    });
    Object.keys(areaLabelEls).forEach(function (k) {
      areaLabelEls[k].classList.toggle('is-dim', !!state.area && state.area !== k);
    });
    caption.textContent = focus ? byId[focus].title : '';
  }

  function render() {
    renderRows();
    renderMap();
    filterBtns.forEach(function (f) { f.el.setAttribute('aria-pressed', String(state.area === f.key)); });
    Object.keys(areaEls).forEach(function (k) { areaEls[k].classList.toggle('is-active', state.area === k); });
  }

  /* ── per-project visuals (SVG + SMIL, 400 × 260) ── */
  function rnd(i) { var x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); }

  function vizSVG(kind, c, ink, title) {
    if (!VIZ[kind]) return '';
    var body = VIZ[kind](c, ink);
    return '<svg viewBox="0 0 400 260" role="img" aria-label="' + title.replace(/"/g, '&quot;') + ' illustration" xmlns="' + SVGNS + '">' + body + '</svg>';
  }

  var VIZ = {
    loop: function (c, ink) {
      var nodes = [[200, 50], [280, 130], [200, 210], [120, 130]];
      return '<circle cx="200" cy="130" r="80" fill="none" stroke="' + ink + '" stroke-width="1.5" stroke-dasharray="3 6"/>' +
        '<circle cx="200" cy="130" r="30" fill="' + c + '" fill-opacity="0.12" stroke="' + c + '">' +
          '<animate attributeName="r" values="18;46;18" dur="6s" repeatCount="indefinite"/>' +
          '<animate attributeName="fill-opacity" values="0.05;0.22;0.05" dur="6s" repeatCount="indefinite"/></circle>' +
        nodes.map(function (n) {
          return '<circle cx="' + n[0] + '" cy="' + n[1] + '" r="5" fill="' + c + '"/>';
        }).join('') +
        '<circle r="7" fill="' + c + '"><animateMotion dur="6s" repeatCount="indefinite" path="M200,50 A80,80 0 1,1 199.9,50"/></circle>';
    },

    ecg: function (c, ink) {
      var d = 'M0,140';
      for (var b = 0; b < 6; b++) {
        var o = b * 100;
        d += ' L' + (o + 30) + ',140 L' + (o + 36) + ',131 L' + (o + 42) + ',140 L' + (o + 50) + ',140 L' + (o + 54) + ',150 L' +
          (o + 60) + ',58 L' + (o + 66) + ',176 L' + (o + 72) + ',140 L' + (o + 84) + ',140 L' + (o + 92) + ',126 L' + (o + 100) + ',140';
      }
      var grid = [40, 100, 160, 220, 280, 340].map(function (x) {
        return '<line x1="' + x + '" y1="30" x2="' + x + '" y2="230" stroke="' + ink + '" stroke-opacity="0.35" stroke-width="0.5"/>';
      }).join('');
      return grid + '<g><path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<animateTransform attributeName="transform" type="translate" values="0 0;-100 0" dur="1.1s" repeatCount="indefinite"/></g>' +
        '<circle cx="372" cy="130" r="5" fill="' + c + '"><animate attributeName="r" values="4;9;4" dur="1.1s" repeatCount="indefinite"/></circle>';
    },

    probe: function (c, ink) {
      // Illustrative shape (peaks at layer 13 of 24), not the measured curve.
      var out = '';
      for (var i = 0; i < 24; i++) {
        var h = 6 + 170 * Math.exp(-Math.pow(i - 13, 2) / 22) * (i < 6 ? 0.25 : 1);
        out += '<rect x="' + (15 + i * 15.2).toFixed(1) + '" y="' + (224 - h).toFixed(1) + '" width="10" height="' + h.toFixed(1) + '" rx="2" fill="' + (i === 13 ? c : ink) + '"/>';
      }
      return out +
        '<rect x="18" y="24" width="2" height="200" fill="' + c + '"><animate attributeName="x" values="18;217;217" keyTimes="0;0.6;1" dur="4s" repeatCount="indefinite"/></rect>';
    },

    book: function (c, ink) {
      var hi = { 3: 0, 9: 0.6, 17: 1.2, 22: 1.8, 34: 2.4, 39: 0.3 }, out = '';
      for (var col = 0; col < 3; col++) {
        for (var r = 0; r < 14; r++) {
          var idx = col * 14 + r, isHi = hi[idx] !== undefined;
          out += '<rect x="' + (20 + col * 125) + '" y="' + (30 + r * 14) + '" width="' + (50 + Math.round(rnd(idx + 1) * 60)) +
            '" height="5" rx="2.5" fill="' + (isHi ? c : ink) + '" opacity="' + (isHi ? 0.35 : 0.45) + '">' +
            (isHi ? '<animate attributeName="opacity" values="0.35;1;0.35" dur="3s" begin="' + hi[idx] + 's" repeatCount="indefinite"/>' : '') +
            '</rect>';
        }
      }
      return out;
    },

    seed: function (c, ink) {
      var out = '';
      ['0s', '1s', '2s'].forEach(function (b) {
        out += '<circle cx="200" cy="130" r="8" fill="none" stroke="' + c + '" stroke-width="1.2">' +
          '<animate attributeName="r" values="8;120" dur="3s" begin="' + b + '" repeatCount="indefinite"/>' +
          '<animate attributeName="stroke-opacity" values="0.8;0" dur="3s" begin="' + b + '" repeatCount="indefinite"/></circle>';
      });
      for (var k = 0; k < 14; k++) {
        var a = k / 14 * Math.PI * 2, rad = 62 + rnd(k + 3) * 48, t = 0.1 + (rad - 62) / 48 * 0.5;
        out += '<circle cx="' + Math.round(200 + Math.cos(a) * rad * 1.4) + '" cy="' + Math.round(130 + Math.sin(a) * rad * 0.85) +
          '" r="5" fill="' + c + '" fill-opacity="0" stroke="' + ink + '">' +
          '<animate attributeName="fill-opacity" values="0;0;1;1;0" keyTimes="0;' + t.toFixed(2) + ';' + (t + 0.08).toFixed(2) + ';0.92;1" dur="6s" repeatCount="indefinite"/></circle>';
      }
      [[192, 124], [208, 124], [192, 138], [208, 138]].forEach(function (s) {
        out += '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="6" fill="' + c + '"/>';
      });
      return out;
    },

    shift: function (c, ink) {
      var A = 'M20,220 C100,220 110,130 160,130 C210,130 230,220 380,220';
      var B = 'M20,220 C160,220 200,50 260,50 C320,50 330,220 380,220';
      return '<line x1="20" y1="220" x2="380" y2="220" stroke="' + ink + '"/>' +
        '<path d="' + A + '" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<path d="' + B + '" fill="' + c + '" fill-opacity="0.12" stroke="' + c + '" stroke-width="2.2">' +
          '<animate attributeName="d" values="' + A + ';' + B + ';' + B + ';' + A + '" keyTimes="0;0.4;0.8;1" dur="6s" repeatCount="indefinite"/></path>';
    },

    antibody: function (c, ink) {
      var out = '';
      for (var m = 0; m < 12; m++) {
        var mx = 40 + rnd(m + 7) * 320, my = 30 + rnd(m + 21) * 200, agg = m < 6;
        var dx = Math.round(230 + (m % 3) * 13 - 13 - mx), dy = Math.round(125 + Math.floor(m / 3) * 12 - 6 - my);
        var path = agg ? '0 0;' + dx + ' ' + dy + ';' + dx + ' ' + dy + ';0 0' : '0 0;4 -3;-3 4;0 0';
        out += '<circle cx="' + Math.round(mx) + '" cy="' + Math.round(my) + '" r="6" fill="' + (agg ? c : ink) + '" fill-opacity="' + (agg ? 1 : 0.6) + '">' +
          '<animateTransform attributeName="transform" type="translate" values="' + path + '" keyTimes="0;0.45;0.8;1" dur="7s" repeatCount="indefinite"/></circle>';
      }
      return out + '<g><path d="M0,0 L0,34 M0,0 L-16,-18 M0,0 L16,-18" fill="none" stroke="' + c + '" stroke-width="5" stroke-linecap="round"/>' +
        '<animateTransform attributeName="transform" type="translate" values="70 200;70 200;225 168;225 168;70 200" keyTimes="0;0.35;0.55;0.85;1" dur="7s" repeatCount="indefinite"/></g>';
    },

    graph: function (c, ink) {
      var hn = [[80, 100], [130, 70], [175, 120], [110, 150], [200, 80], [240, 60], [265, 130], [300, 170], [220, 190], [170, 180], [320, 110], [60, 170]];
      var out = '<ellipse cx="140" cy="110" rx="95" ry="60" fill="' + c + '" fill-opacity="0.08" stroke="' + c + '" stroke-opacity="0.5"/>' +
        '<ellipse cx="250" cy="150" rx="105" ry="62" fill="' + c + '" fill-opacity="0.08" stroke="' + c + '" stroke-opacity="0.5" transform="rotate(-12 250 150)"/>' +
        '<ellipse cx="210" cy="90" rx="70" ry="48" fill="none" stroke="' + ink + '" stroke-dasharray="3 5"/>';
      [2, 4, 7, 8, 10, 9].forEach(function (j) {
        out += '<line x1="265" y1="130" x2="' + hn[j][0] + '" y2="' + hn[j][1] + '" stroke="' + c + '" stroke-opacity="0.55"/>';
      });
      hn.forEach(function (p, j) {
        var dx = Math.round((rnd(j) - 0.5) * 10), dy = Math.round((rnd(j + 9) - 0.5) * 10);
        out += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (j === 6 ? 8 : 5) + '" fill="' + (j === 6 ? c : ink) + '">' +
          '<animateTransform attributeName="transform" type="translate" values="0 0;' + dx + ' ' + dy + ';0 0" dur="' + (4 + rnd(j + 2) * 3).toFixed(1) + 's" repeatCount="indefinite"/></circle>';
      });
      return out;
    },

    ehr: function (c, ink) {
      return '<rect x="20" y="30" width="360" height="50" fill="' + c + '" fill-opacity="0.16"/>' +
        '<rect x="20" y="80" width="360" height="60" fill="' + c + '" fill-opacity="0.07"/>' +
        '<path d="M20,190 C60,185 80,175 120,170 C160,165 180,150 220,135 C260,120 290,100 330,80 L380,66" fill="none" stroke="' + c + '" stroke-width="2.2" stroke-dasharray="520" stroke-dashoffset="520">' +
          '<animate attributeName="stroke-dashoffset" values="520;0;0" keyTimes="0;0.7;1" dur="5s" repeatCount="indefinite"/></path>' +
        [[30, 189], [95, 174], [205, 140], [330, 80]].map(function (o) {
          return '<circle cx="' + o[0] + '" cy="' + o[1] + '" r="5" fill="' + c + '" stroke="' + ink + '"/>';
        }).join('');
    },

    // One patient fans out into six equivalent rewrites; five come back to
    // the same answer, one peels off to a different one.
    fan: function (c, ink) {
      var ys = [48, 80, 112, 144, 176, 208], A = [340, 112], C = [340, 214];
      var out = '';
      ys.forEach(function (y, i) {
        var stray = i === ys.length - 1, end = stray ? C : A;
        var d = 'M52,130 C125,130 125,' + y + ' 195,' + y + ' C270,' + y + ' 265,' + end[1] + ' ' + (end[0] - 12) + ',' + end[1];
        out += '<path d="' + d + '" fill="none" stroke="' + (stray ? c : ink) + '" stroke-width="' + (stray ? 2 : 1.4) + '"' +
          (stray ? '' : ' stroke-opacity="0.8"') + '/>' +
          '<circle r="' + (stray ? 4.5 : 3.5) + '" fill="' + (stray ? c : ink) + '" opacity="0">' +
            '<animateMotion dur="3s" begin="' + (i * 0.12).toFixed(2) + 's" repeatCount="indefinite" path="' + d + '"/>' +
            '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur="3s" begin="' + (i * 0.12).toFixed(2) + 's" repeatCount="indefinite"/></circle>';
      });
      return out +
        '<circle cx="46" cy="130" r="9" fill="' + ink + '"/>' +
        '<circle cx="' + A[0] + '" cy="' + A[1] + '" r="10" fill="' + ink + '"/>' +
        '<circle cx="' + C[0] + '" cy="' + C[1] + '" r="10" fill="none" stroke="' + c + '" stroke-width="2"/>' +
        '<circle cx="' + C[0] + '" cy="' + C[1] + '" r="10" fill="none" stroke="' + c + '">' +
          '<animate attributeName="r" values="10;10;24" keyTimes="0;0.85;1" dur="3s" begin="0.6s" repeatCount="indefinite"/>' +
          '<animate attributeName="stroke-opacity" values="0;0.9;0" keyTimes="0;0.85;1" dur="3s" begin="0.6s" repeatCount="indefinite"/></circle>';
    },

    // Five stalled assets, each held by a lock. New evidence drops onto
    // the fourth; its lock opens and the asset lights up.
    unlock: function (c, ink) {
      var DUR = '6s', HIT = 3, xs = [60, 130, 200, 270, 340], out = '';
      function anim(attr, values, keyTimes, extra) {
        return '<animate attributeName="' + attr + '" values="' + values + '" keyTimes="' + keyTimes + '" dur="' + DUR + '" repeatCount="indefinite"' + (extra || '') + '/>';
      }
      xs.forEach(function (x, i) {
        var hit = i === HIT;
        var shackle = '<path d="M' + (x - 7) + ',176 v-8 a7,7 0 0 1 14,0 v8" fill="none" stroke="' + ink + '" stroke-width="2">' +
          (hit ? '<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -7;0 -7;0 0" keyTimes="0;0.4;0.48;0.9;1" dur="' + DUR + '" repeatCount="indefinite"/>' : '') + '</path>';
        var lock = '<g' + (hit ? '' : ' opacity="0.75"') + '>' +
          '<line x1="' + x + '" y1="134" x2="' + x + '" y2="160" stroke="' + ink + '" stroke-dasharray="2 3" stroke-opacity="0.6"/>' +
          shackle +
          '<rect x="' + (x - 11) + '" y="176" width="22" height="18" rx="3" fill="' + ink + '"/>' +
          (hit ? anim('opacity', '1;1;1;0;0;1', '0;0.4;0.5;0.58;0.9;1') : '') + '</g>';
        var capsule = '<rect x="' + (x - 18) + '" y="70" width="36" height="64" rx="18" fill="' + ink + '" fill-opacity="0.12" stroke="' + ink + '" stroke-opacity="0.6"/>' +
          '<line x1="' + (x - 18) + '" y1="102" x2="' + (x + 18) + '" y2="102" stroke="' + ink + '" stroke-opacity="0.4"/>';
        if (hit) {
          capsule += '<rect x="' + (x - 18) + '" y="70" width="36" height="64" rx="18" fill="' + c + '" stroke="' + c + '" stroke-width="2" opacity="0">' +
            anim('opacity', '0;0;1;1;0', '0;0.5;0.6;0.9;1') + '</rect>' ;
        }
        out += capsule + lock;
      });
      var hx = xs[HIT];
      out += '<circle cx="' + hx + '" r="4.5" fill="' + c + '" opacity="0">' +
        anim('cy', '14;14;168;168', '0;0.25;0.4;1') +
        anim('opacity', '0;0;1;1;0;0', '0;0.24;0.26;0.4;0.43;1') + '</circle>';
      return out +
        '<text x="20" y="232" font-family="ui-monospace, Menlo, monospace" font-size="10" letter-spacing="1.5" fill="' + ink + '">STALLED ASSETS</text>' +
        '<text x="380" y="232" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="10" letter-spacing="1.5" fill="' + c + '" opacity="0">UNLOCKED' +
          anim('opacity', '0;0;1;1;0', '0;0.55;0.62;0.9;1') + '</text>';
    },

    // Bars climb toward a dashed memory ceiling; the last one, using
    // speculation, breaks through it.
    ceiling: function (c, ink) {
      var hs = [120, 135, 150, 205], out = '<line x1="30" y1="80" x2="370" y2="80" stroke="' + ink + '" stroke-width="1.5" stroke-dasharray="5 5"/>' +
        '<text x="30" y="70" font-family="ui-monospace, Menlo, monospace" font-size="10" letter-spacing="1.5" fill="' + ink + '">MEMORY CEILING</text>';
      hs.forEach(function (h, i) {
        var last = i === hs.length - 1, x = 50 + i * 82, y = 230 - h;
        out += '<rect x="' + x + '" y="' + y + '" width="54" height="' + h + '" rx="3" fill="' + (last ? c : ink) + '"' + (last ? '' : ' fill-opacity="0.7"') + '>' +
          '<animate attributeName="height" values="0;' + h + ';' + h + ';0" keyTimes="0;0.35;0.9;1" dur="5s" begin="' + (i * 0.25) + 's" repeatCount="indefinite"/>' +
          '<animate attributeName="y" values="230;' + y + ';' + y + ';230" keyTimes="0;0.35;0.9;1" dur="5s" begin="' + (i * 0.25) + 's" repeatCount="indefinite"/></rect>';
      });
      return out + '<line x1="30" y1="230" x2="370" y2="230" stroke="' + ink + '"/>';
    },

    waves: function (c, ink) {
      function wave(y, amp) {
        var d = 'M0,' + y + ' Q50,' + (y - amp) + ' 100,' + y;
        for (var x = 200; x <= 800; x += 100) d += ' T' + x + ',' + y;
        return d;
      }
      return [[90, 26, c, 2.6, '3.2s'], [140, 18, c, 1.6, '4.4s'], [185, 12, ink, 1.2, '6s']].map(function (w) {
        return '<g><path d="' + wave(w[0], w[1]) + '" fill="none" stroke="' + w[2] + '" stroke-width="' + w[3] + '" stroke-linecap="round"/>' +
          '<animateTransform attributeName="transform" type="translate" values="0 0;-200 0" dur="' + w[4] + '" repeatCount="indefinite"/></g>';
      }).join('');
    }
  };

  /* ── go ── */
  root.classList.add('pj-js');
  readHash();
  render();
  window.addEventListener('hashchange', function () {
    var h = decodeURIComponent(location.hash.slice(1));
    if (byId[h]) openFromMap(h);
  });
})();
