# CEMURM deployment and diagram references

Production serves the Vite PWA on [Vercel](https://cemurm.vercel.app) and uses [hosted Supabase](https://kspnacfcietqikbufcka.supabase.co) for PostgreSQL, Auth and Storage. The frontend returned HTTP 200 on 2026-12-03. Server-side status below comes from the production audit recorded in GitHub.

| Environment | Frontend | Backend |
|---|---|---|
| Production | [Vercel](https://cemurm.vercel.app) | [Hosted Supabase](https://kspnacfcietqikbufcka.supabase.co) |
| Development | Vite on `http://localhost:5173` | Supabase CLI and Docker on `http://127.0.0.1:54321`, with migrations and local seed data |

Use the [local development guide](local-dev.md) for setup and test accounts. The two environments use separate Supabase URLs and publishable keys.

## Open production work

- At the time of the audit, `supabase db push` stopped because hosted Supabase recorded `audience_view` as `0048`, but the repository contains that migration as `0049` and does not have a matching `0048` file. Reconcile the migration history before attempting to apply the three pending versions identified in the audit: `0021`, `0050` and `0051`. The audit also records missing grants that block reads of `org_memberships` in production. [#583](https://github.com/davidjesus516/cemurm/issues/583)
- Set Auth's site URL and redirect allow-list for Vercel. Deploy and configure `feedback-to-issue`, `send-guardian-consent` and `purge-user-storage`. Verify signup and confirmation against the deployed origin. [#584](https://github.com/davidjesus516/cemurm/issues/584)

## Diagram status

| Artifact | Status and editable reference |
|---|---|
| Deployment architecture | **Current.** Edit the [Archify source](uml/current-deployment.archify.json). The [technical specification](technical-spec.md#2-architecture) also shows the environments. |
| [ER diagram](er-diagram.html) | **Current local schema snapshot.** Generated from the local database with the [generator](../scripts/build-er-diagram.mjs) and [viewer template](../scripts/templates/er-diagram.html). Schema changes belong in [migrations](../supabase/migrations/). |
| [Architecture snapshot](architecture-current.html) and [earlier architecture export](diagrams/architecture.html) | **Superseded for deployment.** Retained as architectural history. Use the [current editable source](uml/current-deployment.archify.json) for environment and provider changes. |
| [Education architecture](diagrams/cemurm-education-architecture.html) and [education data model](diagrams/cemurm-education-data-model.html) | **Historical proposals.** Use the [institutional proposal](../openspec/changes/education-institutional-modules/proposal.md) for the planned scope and the current local ER snapshot for implemented tables. |
| [UML diagrams](uml/) | Edit the corresponding `.puml` or `.archify.json` source and regenerate using the [diagram workflow](../skills/cemurm-uml-diagrams/SKILL.md). |

The [contributor guide](../CONTRIBUTING.md) uses pnpm and the current source layout. Its dated correction records the superseded npm and Zustand instructions.
