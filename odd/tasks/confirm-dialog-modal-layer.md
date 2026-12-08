# ConfirmDialog — mounted in the shared modal layer

- **Branch:** `feat/cemurm-ui-ux-confirm-modal`, cut from `feat/cemurm-ui-ux-implementation` (#601),
  because `ConfirmDialog` only exists there.
- **Unit:** the modal behaviour of `src/components/ui/confirm-dialog.tsx`, plus the one screen that
  did not pass its own label.
- **Risk:** low. One shared component and one prop; no data path touched.

## Problem

`ConfirmDialog` rendered `Portal` **empty**, then `Backdrop` and `Popup` as siblings of it. Nothing
positioned the popup: the only geometry it carried was `max-w-sm sm:max-w-md`. So a confirmation was
a block in the page flow, not a dialog — open one from a long song list and it could sit behind the
list, be clipped by its container, or appear wherever the scroll happened to be. The reviewer's
words on #601: *"El `Portal` se renderiza vacío, el fondo y el popup quedan fuera de él."*

## Change

The dialog now mounts through `AlertDialogContent`, the shared component (imported from
`./alert-dialog`), which supplies the portal, the backdrop and the centering transform, plus the
shared `Header` / `Title` / `Description`. The button row stays where it was, so the macOS footer
chrome is not imposed on screens that did not ask for it.

`Songs.jsx` also gets `cancelLabel="Cancel"`: it was the one migrated screen that fell back to the
component's `"Cancelar"` default in an otherwise English UI.

## Verification

Gates, on the slice head:

```bash
pnpm typecheck                        # exit 0
pnpm lint                             # exit 0
pnpm build                            # exit 0
pnpm test                             # 50 files, 631 tests passed
bash scripts/check-visual-contract.sh # OK (12 rules, 0 failing)
```

Browser: a Playwright spec (5 cases) drove the real app in Chromium against the local Supabase
stack, with a short viewport (900×420) and the song list scrolled to the bottom. It asserts the
dialog is in the top layer (not inside the `<ul>` it was opened from), centered within 2 px of the
viewport centre, and fully on screen; that Escape closes it and keeps the song; that Tab never
reaches the list behind it; that Cancel carries the label the screen asked for; and that the action
deletes the row.

```
5 passed (47.5s)      — with the fixed component
5 failed              — with the previous component: `expect(locator).toBeVisible() failed`
```

That second line is the point: the test fails against what shipped in #601, so it measures the
defect and not the component's presence.

**Finding, kept rather than asserted over:** base-ui traps focus with a focus-guard `<span>` that can
own focus for one Tab step, so `popup.contains(activeElement)` is false on that step even though the
page behind never receives focus. The assertion was changed to "nothing inside the list becomes
focusable", which is the guarantee that matters; it was not loosened to "any focus is fine".

## The spec is not in this PR

The harness has no dev server (`playwright.config.js` has no `webServer`, and the E2E workflow starts
none), so today the E2E tier can only exercise fixtures over `request` and never renders the app —
the gap #458 is open to close. Adding the spec here would turn E2E red once this branch retargets to
`main`. The spec is therefore held; it lands with #458 (which adds `webServer`) or as a child of this
slice afterwards. The run above is the evidence, not a claim about CI.

## Files

| Path | State |
|---|---|
| `src/components/ui/confirm-dialog.tsx` | mounts through `AlertDialogContent` |
| `src/features/repertoire/pages/Songs.jsx` | `cancelLabel="Cancel"` |
