# Hydration knowledge policy

Product source: **Ohiya Hydration Knowledge Base — Tahap 1 & 2**, supplied by the
product owner, version 1.0, 2 December 2026. The product owner approved it as the
replacement for the previous weight/activity formula and step-to-volume rules.

## Distinct metrics

- **AKG total-water reference:** food and all beverages. Tables are transcribed
  from the supplied knowledge document's reference to Permenkes RI 28/2019.
  The application does not claim to have independently revalidated the
  regulation's current status.
- **Beverage target:** a user/product setting. Do not copy an AKG value into it,
  derive it from weight/activity, or silently replace it when saving a profile.
- **Recorded beverages:** observed log entries, not measured total water intake,
  hydration status, sweat loss, or fluid needs. Missing logs are unknown intake.

## Knowledge and product rules

The structured source, age/sex table, special-condition reference additions and
review date live in `lib/hydration-knowledge.ts`. Do not interpolate age bands or
guess missing demographic fields. Ages 65 through 80 inclusive use the 65–80
band; the last band applies after that range. Infant references are knowledge
only, not an infant drinking recommendation. The current profile UI remains
limited to ages 5–70.

The walking ranges 0–2,000, 2,001–5,000, 5,001–10,000 and over 10,000 are **product
groupings**, not medical thresholds. They select educational copy only. Unknown
sensor data is not zero steps. The 30°C hot-weather copy threshold is also a
product choice, not a physiological coefficient; actual available weather data
is used without requesting new permissions.

Weekly averages and progress use recorded days and disclose sample coverage.
Period comparisons use the same elapsed window and show each sample size.
Within-day gaps remain gaps between entries, not verified waking-hour gaps.
Do not infer sleep, missing drinks, grams of sugar, or a clinical diagnosis.

## Safety and backwards compatibility

Do not encourage rapid catch-up drinking or automatic increases, especially for
fluid restrictions or special conditions. Generic AKG pregnancy/lactation
additions are not applied to beverage targets. Follow health-professional
guidance. Users can retain a manual target and disable reminders; do not collect
unnecessary diagnoses.

Older target adjustments already explicitly accepted by users stay attached to
their original dates so charts, achievements and shared summaries do not change
retroactively. There is no UI or context action to create new step-derived
adjustments. No drink history is deleted or uploaded by this change.

The existing user-scheduled reminder system remains in place. The source
document's optional exercise-session tracking, snooze/quiet-hours extensions,
and learned reminder timing are not implemented by the core knowledge update.
