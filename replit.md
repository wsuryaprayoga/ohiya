# Ohiya!

An Indonesian mobile drinking tracker based on the user's Ohiya! Figma designs, with Google sign-in and device-local hydration records.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (managed `PORT`)
- `pnpm --filter @workspace/ohiya run dev` — mobile app; run through its managed workflow for preview environment variables
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run test:social` — development-only integration fixtures for consent, connections, aggregate replacement, and simulated funds; cleans up its synthetic accounts
- `pnpm --filter @workspace/ohiya run test:logic` — local drink, target, date, sensor-delta and demo-ledger regression tests
- Required env: `DATABASE_URL` — Postgres connection string
- Optional env: `OHIYA_ADMIN_EMAILS` — comma-separated verified admin emails; dashboard access stays disabled when empty

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- Preserve the supplied Figma design rather than inventing a replacement visual identity.
- Google sign-in provides online identity; hydration records and preferences remain on the device, isolated per account.
- Do not add cloud synchronization or server-side hydration storage without the user's approval.
- Approved Duta exception: store referral relationships, simulation membership periods, and only the latest recording date after Duta consent. Never upload hydration contents or amounts. Duta payment QR and commissions are explicitly simulations until real payment verification exists.
- Approved Keluarga exception: after separate revocable consent and mutual connection acceptance, share local calendar date, total ml, and effective daily target for up to 14 daily aggregates. Sharing each day's last drink time requires additional versioned consent from BOTH parties; detailed drink entries, sugar, steps, location, email, and body fields remain private. Revoking sharing deletes own aggregates and push registrations; disconnecting removes access and clears aggregates when no accepted connections remain. Queued writes require the current consent token and revision. Real-family nudge uses Expo Push with opt-in device registration; Satria demo simulates locally and never registers or sends push.
- Withdrawals remain simulations for real and demo accounts. Store only an example bank label, sample last four digits, amount, dates and status; never collect full real account numbers or initiate transfers.
- Never fabricate sensor data in the Satria demo. Steps are an activity proxy, never a steps-to-ml conversion. By the user's explicit product decision, the tracking target follows the age/sex AKG value when available; show its age band/source, preserve manual overrides, and retain the current value when reference data is insufficient. AKG covers food plus beverages while Ohiya logs beverages only; never call the log total-water measurement or hydration diagnosis. AKG profile changes may change target-based historical summaries; do not delete drink history. Legacy accepted step bonuses remain stored but no longer modify targets. Weight, activity and weather must not add ml.
- Approved analytics exception: adults who opt in to the current notice send post-consent daily summaries: volume/target/count, per-drink-type totals, WIB hourly histograms and within-day gap aggregates, gender, age range (not exact age), city name (never device coordinates), activity and exercise categories, platform/version. Detailed entries, exact timestamps, sugar, weight and GPS stay outside analytics. Retain events for 180 days; admin sees aggregates only; revoking consent deletes linked events. A broader scope requires renewed consent and never backfills pre-consent records. Payment data is simulated until verified payment sources are integrated.
- Body profile uses canonical kilograms with Kg/Lbs presentation; new optional profile fields must remain compatible with existing device data.
- Weather uses foreground location only after consent. Approximate coordinates are processed by the API without persistence or request-body logging, using Open-Meteo and OpenStreetMap Nominatim; no hydration/body data is accepted by the weather endpoint.
- Public weather providers have service/usage limits; assess their terms and select an appropriate provider plan before commercial-scale rollout.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
