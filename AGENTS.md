<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- All app data goes through `src/lib/store.ts` (`useData`, `useActions`) and persists in Lovable Cloud; invalidate the shared data query after writes. Why: the team must see the same saved records.
- Agent account administration uses director-authorized server functions and the privileged server client; passwords stay in Auth and only normalized logins go in profiles. Why: account creation and password resets must never expose privileged credentials to the browser.
- Business rules are pure functions in `src/lib/logic.ts`, tested in `src/test/logic.test.ts`; pages call store actions, never mutate data inline. Why: local validation and database actions keep stock, debt and cash consistent.
- Gate date/"today" output on `ready` from `useData`. Why: avoids hydration mismatches.
- Shop registration uses the shared `AddShopButton` (it hides itself without the `add_shop` right) on the clients and orders screens for directors and agents and on the director's home, writes through `register_shop`, and uses the signed-in database identity for visits. Why: one flow preserves shop history and prevents impersonation.
- Leaflet lives only in `src/components/AgentMap.tsx`, loaded with `React.lazy` behind `<ClientOnly>`. Why: it touches `window` on import.
- Driving routes come from the public OSRM service through the pure helpers in `src/lib/route.ts` (tested in `src/test/route.test.ts`); `AgentMap` only draws the result on its own layer. Why: route maths stays testable and the pin layer can redraw without wiping the route.
- UI text is Uzbek (Latin). Shared page pieces (cards, bottom-sheet forms, inputs) come from `src/components/kit.tsx`.
- PWA is manifest-only (`public/manifest.webmanifest`); no service worker. Why: offline was not requested and workers break previews.

- Shop reads use `list_clients` through the shared store; direct client SELECT excludes debt. Why: the database masks debt for agents without debt or payment access.
- Permission switches gate shared action controls and route navigation; privileged writes recheck permissions in Cloud. Why: hiding a control is not authorization.
- Permission keys, each role's switch list and its starting values live in `src/lib/permissions.ts`; `canUse`/`can` in `src/lib/access.ts` apply them to agents and ekspeditors alike (tested in `src/test/access.test.ts`), and Cloud checks the same keys with `is_staff` + `has_permission`. Why: one switch must mean the same thing in the form, the menu and the database.
- Receipt text is built by pure functions in `src/lib/receipt.ts` (tested in `src/test/receipt.test.ts`) and sent with the shared `TelegramReceiptButton` / `ReceiptDone` from `src/components/Receipt.tsx` via a Telegram share link, no bot. Why: one receipt format on every screen and no paid API.
- Staff orders, and Rahbar orders saved for an agent, start as `new` (`waitsForOperator` in `logic.ts`, mirrored in `place_order`); only `confirm_order` (Operator or Rahbar) edits quantities, assigns the Ekspeditor and moves them to `confirmed`, after which nothing edits the lines; an assigned order is visible only to its Ekspeditor. Why: the confirmed order is what the warehouse and driver act on.
- Live refresh is one `useLiveUpdates` subscription in the signed-in layout; every table it listens to must be in the `supabase_realtime` publication, and it refetches after a reconnect. Why: a table missing from the publication silently never refreshes open screens.
