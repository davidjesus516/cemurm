import { createElement as h, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ModuleRouter, ModuleStateProvider, ModuleStateContext } from '../../../src/app/moduleRouting.jsx';
import { MemoryRouter } from 'react-router-dom';

const table = [{ path: '/auth', element: h('input', { 'aria-label': 'Draft' }) }, { path: '/inventory', moduleKey: 'inventory' }];
function Probe() {
  return h('output', null, JSON.stringify(useContext(ModuleStateContext)));
}

export function mount() {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const route = h(MemoryRouter, { initialEntries: ['/auth'] }, h(ModuleRouter, { table }));
  const calls = [];
  const load = orgId => new Promise((resolve, reject) => calls.push({ orgId, resolve, reject }));
  return {
    calls,
    render(orgId, userId) {
      flushSync(() => root.render(h(ModuleStateProvider, { orgId, userId, load }, h(Probe), route)));
      return host.textContent;
    },
  };
}
