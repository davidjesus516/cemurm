import { createElement as h, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { Link, MemoryRouter } from 'react-router-dom';
import { NAV_CARDS } from '../../../src/app/moduleNavigation.js';


// The production catalog has no institutional destinations yet.
NAV_CARDS.push({ label: 'Probe', links: [{ href: '/stock', label: 'Stock', moduleKey: 'inventory' }] });
const { ModuleNavContext, ModuleStateProvider, ModuleRouter } = await import('../../../src/app/moduleRouting.jsx');
const { default: Panel } = await import('../../../src/features/orgs/pages/OrganizationModuleSettings.jsx');
const table = [
  { path: '/', element: h(Panel) },
  { path: '/stock', moduleKey: 'inventory', element: h('p', null, 'Inventory page') },
  { path: '*', element: h('p', null, 'Hidden') },
];
function Shell() {
  const links = useContext(ModuleNavContext).flatMap(card => card.links);
  return h(MemoryRouter, null,
    links.some(link => link.href === '/stock') && h(Link, { to: '/stock' }, 'Stock'),
    h(Link, { to: '/' }, 'Panel'), h(Link, { to: '/stock' }, 'Direct URL'),
    h(ModuleRouter, { table }));
}
const root = createRoot(document.getElementById('root'));
window.account = (userId, orgId) => root.render(h(ModuleStateProvider, { userId, orgId }, h(Shell)));
window.account('first');
