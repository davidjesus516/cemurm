import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RequireOrgOwner } from '../../../src/app/providers/RequireOrgOwner.jsx';
import '../../../src/app/index.css';
import Organizations from '../../../src/features/orgs/pages/Organizations.jsx';
import Panel from '../../../src/features/orgs/pages/OrganizationModuleSettings.jsx';

createRoot(document.getElementById('root')).render(
  h(MemoryRouter, null, h(Routes, null,
    h(Route, { path: '/', element: h(Organizations) }),
    h(Route, { element: h(RequireOrgOwner) },
      h(Route, { path: '/settings/organization', element: h(Panel) })),
  )),
);
