#!/usr/bin/env node
/**
 * Genera el explorador interactivo del roadmap H1-H13.
 *
 *   node scripts/build-hito-roadmap-explorer.mjs
 *
 * Lee docs/diagrams/hito-roadmap-h1-h13.data.json y escribe
 * docs/diagrams/hito-roadmap-h1-h13.explorer.html — un HTML standalone, sin
 * red y sin dependencias, que se abre con doble click.
 *
 * El detalle de cada hito vive en el JSON, no en el HTML: el JSON se lee, se
 * revisa y se actualiza; el HTML es el artefacto que se abre.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = resolve(repoRoot, 'docs/diagrams/hito-roadmap-h1-h13.data.json');
const outPath = resolve(repoRoot, 'docs/diagrams/hito-roadmap-h1-h13.explorer.html');

const data = JSON.parse(readFileSync(dataPath, 'utf8'));

/** Escapa para interpolar dentro de un template literal de HTML. */
const AMP = String.fromCharCode(38);
const ESCAPE_MAP = {
  [String.fromCharCode(38)]: AMP + 'amp;',
  [String.fromCharCode(60)]: AMP + 'lt;',
  [String.fromCharCode(62)]: AMP + 'gt;',
  [String.fromCharCode(34)]: AMP + 'quot;',
  [String.fromCharCode(39)]: AMP + '#39;',
};
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);

const STATUS_META = {
  delivered: { label: 'Entregado', dot: 'emerald' },
  partial: { label: 'Parcial', dot: 'amber' },
  active: { label: 'En curso', dot: 'cyan' },
  planned: { label: 'Planeado', dot: 'slate' },
  conditional: { label: 'Condicional', dot: 'violet' },
};

const hitosHtml = data.hitos
  .map((hito) => {
    const meta = STATUS_META[hito.status] ?? STATUS_META.planned;
    const features = hito.features
      .map(
        (f) =>
          `<li class="feat"><code>features/${esc(f.name)}.feature</code><span class="feat-n">${f.scenarios}</span>${f.note ? `<span class="feat-note">${esc(f.note)}</span>` : ''}</li>`,
      )
      .join('\n');
    const scope = hito.scope.map((s) => `<li>${esc(s)}</li>`).join('\n');
    const caveats = hito.caveats.map((c) => `<li>${esc(c)}</li>`).join('\n');
    const evidence = hito.evidence.map((e) => `<code>${esc(e)}</code>`).join(' · ');

    return `
    <article class="hito" id="${esc(hito.id)}" data-group="${esc(hito.group)}" data-status="${esc(hito.status)}" data-search="${esc(
      [hito.title, hito.summary, hito.goal, hito.statusLabel, ...hito.features.map((f) => f.name)]
        .join(' ')
        .toLowerCase(),
    )}">
      <button class="hito-head" type="button" aria-expanded="false" aria-controls="${esc(hito.id)}-body">
        <span class="hito-n">H${hito.n}</span>
        <span class="hito-head-main">
          <span class="hito-title">${esc(hito.title)}</span>
          <span class="hito-summary">${esc(hito.summary)}</span>
        </span>
        <span class="chip chip-${esc(meta.dot)}">${esc(meta.label)}</span>
        <span class="chev" aria-hidden="true"></span>
      </button>
      <div class="hito-body" id="${esc(hito.id)}-body" hidden>
        <div class="grid">
          <section class="block">
            <h4>Objetivo</h4>
            <p>${esc(hito.goal)}</p>
          </section>
          <section class="block">
            <h4>Alcance</h4>
            <ul>${scope}</ul>
          </section>
          <section class="block">
            <h4>Estado real</h4>
            <p>${esc(hito.delivered)}</p>
            ${caveats ? `<ul class="caveats">${caveats}</ul>` : ''}
          </section>
          <section class="block">
            <h4>BDD</h4>
            <ul class="feats">${features}</ul>
          </section>
        </div>
        <p class="evidence">Evidencia: ${evidence}</p>
      </div>
    </article>`;
  })
  .join('\n');

const invariantsHtml = data.invariants
  .map((inv, i) => `<li><span class="inv-n">${i + 1}</span>${esc(inv)}</li>`)
  .join('\n');

const decisionsHtml = data.openDecisions
  .map(
    (d) =>
      `<li><span class="dec-n">${d.n}</span><span class="dec-text">${esc(d.text)}</span><span class="dec-blocks">bloquea ${esc(d.blocks)}</span><span class="dec-state">${esc(d.state)}</span></li>`,
  )
  .join('\n');

const html = `<!doctype html>
<html lang="es" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(data.meta.title)}</title>
<style>
  /* ── Tokens ──────────────────────────────────────────────────────────────
     Mismo lenguaje visual que el export archify: slate + un acento ámbar.
     El ámbar es el acento único; el color de estado vive en la escala de
     estado y no se usa como acento de interfaz. */
  :root {
    --bg: #f8fafc;
    --panel: #ffffff;
    --panel-border: #e2e8f0;
    --text: #0f172a;
    --text-muted: #64748b;
    --text-faint: #94a3b8;
    --grid: #e2e8f0;
    --accent: #d97706;
    --accent-soft: rgba(251, 191, 36, 0.14);
    --state-delivered: #059669;
    --state-partial: #d97706;
    --state-active: #0891b2;
    --state-planned: #64748b;
    --state-conditional: #7c3aed;
    --radius: 0.5rem;
    --radius-sm: 0.35rem;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --sans: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  html[data-theme="dark"] {
    --bg: #020617;
    --panel: rgba(15, 23, 42, 0.72);
    --panel-border: #1e293b;
    --text: #f8fafc;
    --text-muted: #94a3b8;
    --text-faint: #64748b;
    --grid: #1e293b;
    --accent: #fbbf24;
    --accent-soft: rgba(251, 191, 36, 0.16);
    --state-delivered: #34d399;
    --state-partial: #fbbf24;
    --state-active: #22d3ee;
    --state-planned: #94a3b8;
    --state-conditional: #a78bfa;
  }

  * { box-sizing: border-box; }
  html { color-scheme: light; }
  html[data-theme="dark"] { color-scheme: dark; }
  body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--text);
    font: 400 15px/1.6 var(--sans);
    -webkit-font-smoothing: antialiased;
  }

  .wrap { max-width: 68rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }

  /* ── Cabecera ───────────────────────────────────────────────────────── */
  header.top { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; justify-content: space-between; }
  .brand { display: flex; gap: 0.75rem; align-items: flex-start; }
  .brand-dot { width: 0.7rem; height: 0.7rem; border-radius: 50%; background: var(--accent); margin-top: 0.55rem; flex: none; }
  h1 { font-size: 1.5rem; line-height: 1.25; margin: 0; letter-spacing: -0.015em; }
  .sub { color: var(--text-muted); margin: 0.3rem 0 0; font-size: 0.9rem; }
  .meta-line { color: var(--text-faint); font-size: 0.8rem; margin: 0.45rem 0 0; font-family: var(--mono); }

  .theme-toggle {
    border: 1px solid var(--panel-border); background: var(--panel); color: var(--text);
    border-radius: 999px; padding: 0.5rem 0.95rem; font: inherit; font-size: 0.85rem;
    cursor: pointer; min-height: 44px;
  }
  .theme-toggle:hover { border-color: var(--accent); }

  /* ── Barra de filtros ──────────────────────────────────────────────── */
  .controls {
    display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center;
    margin: 1.75rem 0 0; padding: 0.85rem 1rem;
    background: var(--panel); border: 1px solid var(--panel-border); border-radius: var(--radius);
    position: sticky; top: 0; z-index: 10; backdrop-filter: blur(8px);
  }
  .filters { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .filter {
    border: 1px solid var(--panel-border); background: transparent; color: var(--text-muted);
    border-radius: 999px; padding: 0.45rem 0.85rem; font: inherit; font-size: 0.82rem; cursor: pointer; min-height: 40px;
  }
  .filter:hover { color: var(--text); border-color: var(--accent); }
  .filter[aria-pressed="true"] { background: var(--accent-soft); border-color: var(--accent); color: var(--text); }
  .search {
    flex: 1 1 14rem; min-width: 10rem; padding: 0.55rem 0.85rem; font: inherit; font-size: 0.88rem;
    color: var(--text); background: var(--bg); border: 1px solid var(--panel-border); border-radius: var(--radius-sm); min-height: 44px;
  }
  .search:focus-visible, .filter:focus-visible, .theme-toggle:focus-visible, .hito-head:focus-visible {
    outline: 2px solid var(--accent); outline-offset: 2px;
  }

  /* ── Resumen ───────────────────────────────────────────────────────── */
  .summary-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; margin: 1.5rem 0 0;
  }
  .stat { background: var(--panel); border: 1px solid var(--panel-border); border-radius: var(--radius); padding: 0.9rem 1rem; }
  .stat-n { font-size: 1.6rem; font-weight: 600; line-height: 1.1; letter-spacing: -0.02em; }
  .stat-l { color: var(--text-muted); font-size: 0.82rem; margin-top: 0.25rem; }
  .stat .dot { display: inline-block; width: 0.5rem; height: 0.5rem; border-radius: 50%; margin-right: 0.4rem; vertical-align: 0.1em; }
  .dot-delivered { background: var(--state-delivered); }
  .dot-partial { background: var(--state-partial); }
  .dot-active { background: var(--state-active); }
  .dot-planned { background: var(--state-planned); }
  .dot-conditional { background: var(--state-conditional); }

  h2.section {
    font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.09em; color: var(--text-faint);
    margin: 2.25rem 0 0.75rem; font-weight: 600;
  }

  /* ── Fichas de hito ─────────────────────────────────────────────────── */
  .hito {
    background: var(--panel); border: 1px solid var(--panel-border); border-radius: var(--radius);
    margin-bottom: 0.6rem; overflow: hidden;
  }
  .hito[hidden] { display: none; }
  .hito-head {
    width: 100%; display: grid; grid-template-columns: auto 1fr auto auto; gap: 0.85rem; align-items: center;
    padding: 0.95rem 1.1rem; background: transparent; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer;
    min-height: 56px;
  }
  .hito-head:hover { background: var(--accent-soft); }
  .hito-n { font-family: var(--mono); font-size: 0.85rem; color: var(--text-muted); min-width: 2rem; }
  .hito-head-main { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .hito-title { font-weight: 600; letter-spacing: -0.01em; }
  .hito-summary { color: var(--text-muted); font-size: 0.85rem; }
  .chip {
    font-size: 0.74rem; padding: 0.22rem 0.6rem; border-radius: 999px; white-space: nowrap;
    border: 1px solid currentColor; font-weight: 500;
  }
  .chip-emerald { color: var(--state-delivered); }
  .chip-amber { color: var(--state-partial); }
  .chip-cyan { color: var(--state-active); }
  .chip-slate { color: var(--state-planned); }
  .chip-violet { color: var(--state-conditional); }
  .chev { width: 0.55rem; height: 0.55rem; border-right: 2px solid var(--text-faint); border-bottom: 2px solid var(--text-faint); transform: rotate(45deg); transition: transform 160ms ease; flex: none; }
  .hito-head[aria-expanded="true"] .chev { transform: rotate(-135deg); }

  .hito-body { padding: 0 1.1rem 1.1rem; border-top: 1px solid var(--panel-border); }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 1.25rem; padding-top: 1rem; }
  .block h4 { margin: 0 0 0.4rem; font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--text-faint); font-weight: 600; }
  .block p { margin: 0; }
  .block ul { margin: 0; padding-left: 1.1rem; }
  .block li { margin-bottom: 0.3rem; }
  .caveats { margin-top: 0.6rem !important; color: var(--text-muted); font-size: 0.88rem; }
  .feats { list-style: none; padding: 0 !important; }
  .feat { display: grid; grid-template-columns: 1fr auto; gap: 0.5rem; align-items: baseline; padding: 0.25rem 0; border-bottom: 1px dotted var(--panel-border); }
  .feat:last-child { border-bottom: 0; }
  .feat code, .evidence code { font-family: var(--mono); font-size: 0.78rem; color: var(--text-muted); }
  .feat-n { font-family: var(--mono); font-size: 0.78rem; color: var(--text-faint); }
  .feat-note { grid-column: 1 / -1; color: var(--text-faint); font-size: 0.78rem; }
  .evidence { margin: 1rem 0 0; color: var(--text-faint); font-size: 0.8rem; }

  /* ── Invariantes y decisiones ───────────────────────────────────────── */
  .panel { background: var(--panel); border: 1px solid var(--panel-border); border-radius: var(--radius); padding: 1.1rem 1.25rem; }
  .invariants { list-style: none; margin: 0; padding: 0; }
  .invariants li { display: grid; grid-template-columns: 1.6rem 1fr; gap: 0.6rem; padding: 0.45rem 0; border-bottom: 1px dotted var(--panel-border); }
  .invariants li:last-child { border-bottom: 0; }
  .inv-n { font-family: var(--mono); font-size: 0.78rem; color: var(--accent); }
  .decisions { list-style: none; margin: 0; padding: 0; }
  .decisions li { display: grid; grid-template-columns: 1.6rem 1fr auto; gap: 0.6rem 0.9rem; align-items: baseline; padding: 0.5rem 0; border-bottom: 1px dotted var(--panel-border); }
  .decisions li:last-child { border-bottom: 0; }
  .dec-n { font-family: var(--mono); font-size: 0.78rem; color: var(--text-faint); }
  .dec-text { font-weight: 500; }
  .dec-blocks { font-family: var(--mono); font-size: 0.76rem; color: var(--accent); white-space: nowrap; }
  .dec-state { grid-column: 2 / -1; color: var(--text-faint); font-size: 0.8rem; }

  footer { margin-top: 2.5rem; padding-top: 1.25rem; border-top: 1px solid var(--panel-border); color: var(--text-faint); font-size: 0.8rem; }
  footer a { color: var(--text-muted); }

  .empty { display: none; text-align: center; padding: 2.5rem 1rem; color: var(--text-faint); }
  .empty.show { display: block; }

  @media (max-width: 640px) {
    .hito-head { grid-template-columns: auto 1fr auto; row-gap: 0.5rem; }
    .chip { grid-column: 3; grid-row: 1; }
    .chev { grid-column: 3; grid-row: 2; justify-self: end; }
    .decisions li { grid-template-columns: 1.4rem 1fr; }
    .dec-blocks { grid-column: 2; }
  }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <div class="brand">
      <span class="brand-dot" aria-hidden="true"></span>
      <div>
        <h1>${esc(data.meta.title)}</h1>
        <p class="sub">${esc(data.meta.subtitle)}</p>
        <p class="meta-line">Verificado contra main ${esc(data.meta.revisionShort)} · ${esc(
          data.meta.verifiedOn,
        )} · fuente única de la expansión: ${esc(data.meta.sourceOfTruth)} (${esc(data.meta.decision)})</p>
      </div>
    </div>
    <button class="theme-toggle" id="theme-toggle" type="button">Tema</button>
  </header>

  <div class="controls">
    <div class="filters" role="group" aria-label="Filtrar por grupo">
      <button class="filter" type="button" data-group="all" aria-pressed="true">Todos</button>
      <button class="filter" type="button" data-group="mvp" aria-pressed="false">Base MVP (H1–H6)</button>
      <button class="filter" type="button" data-group="expansion" aria-pressed="false">Expansión (H7–H13)</button>
    </div>
    <div class="filters" role="group" aria-label="Filtrar por estado">
      <button class="filter" type="button" data-status="all" aria-pressed="true">Todo estado</button>
      <button class="filter" type="button" data-status="delivered" aria-pressed="false">Entregado</button>
      <button class="filter" type="button" data-status="partial" aria-pressed="false">Parcial</button>
      <button class="filter" type="button" data-status="active" aria-pressed="false">En curso</button>
      <button class="filter" type="button" data-status="planned" aria-pressed="false">Planeado</button>
      <button class="filter" type="button" data-status="conditional" aria-pressed="false">Condicional</button>
    </div>
    <input class="search" id="search" type="search" placeholder="Buscar hito, feature o objetivo…" aria-label="Buscar">
  </div>

  <div class="summary-grid">
    <div class="stat"><div class="stat-n">6</div><div class="stat-l">hitos del núcleo musical, H1–H6</div></div>
    <div class="stat"><div class="stat-n"><span class="dot dot-delivered"></span>${esc(
      data.hitos.filter((h) => h.status === 'delivered').length,
    )}</div><div class="stat-l">entregados y en main</div></div>
    <div class="stat"><div class="stat-n"><span class="dot dot-partial"></span>${esc(
      data.hitos.filter((h) => h.status === 'partial').length,
    )}</div><div class="stat-l">parciales</div></div>
    <div class="stat"><div class="stat-n"><span class="dot dot-active"></span>${esc(
      data.hitos.filter((h) => h.status === 'active').length,
    )}</div><div class="stat-l">en curso, con PRs abiertos</div></div>
    <div class="stat"><div class="stat-n"><span class="dot dot-planned"></span>${esc(
      data.hitos.filter((h) => h.status === 'planned').length,
    )}</div><div class="stat-l">planeados</div></div>
    <div class="stat"><div class="stat-n"><span class="dot dot-conditional"></span>${esc(
      data.hitos.filter((h) => h.status === 'conditional').length,
    )}</div><div class="stat-l">condicionales</div></div>
  </div>

  <h2 class="section">Los 13 hitos</h2>
  <p class="sub" style="margin: -0.35rem 0 0.9rem">Cada fila es un resumen. Abrila para el alcance, el estado real verificado y la evidencia.</p>
${hitosHtml}
  <p class="empty" id="empty">Ningún hito coincide con el filtro.</p>

  <h2 class="section">Invariantes de la expansión</h2>
  <div class="panel"><ul class="invariants">${invariantsHtml}</ul></div>

  <h2 class="section">Decisiones abiertas que bloquean diseño</h2>
  <div class="panel"><ul class="decisions">${decisionsHtml}</ul></div>

  <footer>
    <p>Fuente única de la expansión H7–H13: <code>${esc(data.meta.sourceOfTruth)}</code> (${esc(
      data.meta.decision,
    )}). Los hitos H1–H6 se describen en <code>docs/mvp-scope.md</code>. Estado verificado contra <code>main</code> ${esc(
      data.meta.revisionShort,
    )}.</p>
    <p>Diagrama del roadmap: <a href="hito-roadmap-h1-h13.html">hito-roadmap-h1-h13.html</a> · Especificación: <a href="hito-roadmap-h1-h13.archify.json">hito-roadmap-h1-h13.archify.json</a></p>
  </footer>
</div>

<script>
(function () {
  'use strict';

  var root = document.documentElement;
  var toggle = document.getElementById('theme-toggle');
  var search = document.getElementById('search');
  var empty = document.getElementById('empty');
  var hitos = Array.prototype.slice.call(document.querySelectorAll('.hito'));

  /* Tema: por defecto claro, como el export archify; el toggle alterna y la
     preferencia se recuerda solo en esta sesión del documento. */
  try {
    var saved = sessionStorage.getItem('cemurm-roadmap-theme');
    if (saved) root.setAttribute('data-theme', saved);
  } catch (e) { /* sessionStorage bloqueado: se queda el tema por defecto */ }
  toggle.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { sessionStorage.setItem('cemurm-roadmap-theme', next); } catch (e) { /* ignorado */ }
  });

  /* Acordeón: una ficha abierta a la vez.
     El hash permite enlazar un hito puntual: #h7 abre H7 al cargar. */
  function closeAll() {
    hitos.forEach(function (other) {
      other.querySelector('.hito-head').setAttribute('aria-expanded', 'false');
      document.getElementById(other.id + '-body').hidden = true;
    });
  }
  function openHito(id, scroll) {
    var hito = document.getElementById(id);
    if (!hito) return false;
    var head = hito.querySelector('.hito-head');
    var body = document.getElementById(id + '-body');
    closeAll();
    head.setAttribute('aria-expanded', 'true');
    body.hidden = false;
    if (scroll) {
      var y = hito.getBoundingClientRect().top + window.scrollY - scrollOffset();
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
    return true;
  }

  /* La barra de filtros es sticky: el offset deja la ficha abierta debajo,
     no tapada. */
  function scrollOffset() {
    var controls = document.querySelector('.controls');
    return (controls ? controls.getBoundingClientRect().height : 0) + 16;
  }

  hitos.forEach(function (hito) {
    var head = hito.querySelector('.hito-head');
    head.addEventListener('click', function () {
      var open = head.getAttribute('aria-expanded') === 'true';
      if (open) {
        closeAll();
        if (location.hash === '#' + hito.id) history.replaceState(null, '', location.pathname + location.search);
      } else {
        openHito(hito.id, false);
        history.replaceState(null, '', '#' + hito.id);
      }
    });
  });

  window.addEventListener('hashchange', function () {
    if (location.hash) openHito(location.hash.slice(1), true);
  });

  /* Filtros: grupo, estado y texto. */
  var groupFilters = Array.prototype.slice.call(document.querySelectorAll('[data-group]'))
    .filter(function (el) { return el.classList.contains('filter'); });
  var statusFilters = Array.prototype.slice.call(document.querySelectorAll('[data-status]'))
    .filter(function (el) { return el.classList.contains('filter'); });

  var activeGroup = 'all';
  var activeStatus = 'all';

  function apply() {
    var query = (search.value || '').trim().toLowerCase();
    var visible = 0;
    hitos.forEach(function (hito) {
      var matchesGroup = activeGroup === 'all' || hito.dataset.group === activeGroup;
      var matchesStatus = activeStatus === 'all' || hito.dataset.status === activeStatus;
      var matchesQuery = !query || hito.dataset.search.indexOf(query) !== -1;
      var show = matchesGroup && matchesStatus && matchesQuery;
      hito.hidden = !show;
      if (show) visible += 1;
    });
    empty.classList.toggle('show', visible === 0);
  }

  groupFilters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeGroup = btn.dataset.group;
      groupFilters.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      apply();
    });
  });
  statusFilters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeStatus = btn.dataset.status;
      statusFilters.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      apply();
    });
  });
  search.addEventListener('input', apply);

  apply();

  /* Deep-link: #h7 abre la ficha H7 al cargar.
     Se espera al evento load porque el scroll nativo al ancla ocurre después
     del parseo y pisaría el ajuste. */
  if (location.hash) {
    var target = location.hash.slice(1);
    if (document.getElementById(target)) {
      openHito(target, false);
      var settle = function () {
        var y = document.getElementById(target).getBoundingClientRect().top + window.scrollY - scrollOffset();
        window.scrollTo(0, y);
      };
      window.addEventListener('load', function () {
        settle();
        requestAnimationFrame(settle);
      });
      setTimeout(settle, 120);
    }
  }
})();
</script>
</body>
</html>
`;

writeFileSync(outPath, html, 'utf8');
console.log(`escrito ${outPath} (${html.length} bytes)`);
