# Hydration knowledge policy

Product source: **Ohiya Hydration Knowledge Base — Tahap 1 & 2**, supplied by the
product owner, version 1.0, 2 December 2026. The product owner approved it as the
replacement for the previous weight/activity formula and step-to-volume rules.
After reviewing the distinction in the source document, the product owner
explicitly chose to use the age/sex AKG value as the app's single tracking
target and to replace existing targets when an age/sex reference is available.
This is a product decision; it does not change what the AKG measures.

## Distinct metrics

- **AKG total-water reference:** food and all beverages. Tables are transcribed
  from the supplied knowledge document's reference to Permenkes RI 28/2019.
  The application does not claim to have independently revalidated the
  regulation's current status.
- **Tracking target:** by explicit product-owner decision, this starts at the
  matching AKG value when the profile has enough data. Eligible legacy targets
  migrate to that value. Saving an AKG-following profile updates it; if age or
  sex is insufficient, retain its current value and ask for profile data.
- **Manual override:** +/- changes the target to a custom value. It remains
  custom when profile fields change until the user selects “Gunakan acuan AKG”.
- **Important limitation:** the AKG value covers water from foods and all
  beverages, while Ohiya records beverages only. Display the source/age band,
  do not call the beverage log a measurement of total water or hydration status,
  and preserve manual adjustment for individual clinician guidance.
- Do not derive targets from weight, activity, steps, weather, exercise
  frequency, pregnancy/lactation additions, or unvalidated coefficients.
- **Recorded beverages:** observed log entries, not measured total water intake,
  hydration status, sweat loss, or fluid needs. Missing logs are unknown intake.

## Knowledge and product rules

The structured source, age/sex table, special-condition reference additions and
review date live in `lib/hydration-knowledge.ts`. Do not interpolate age bands or
guess missing demographic fields. Ages 65 through 80 inclusive use the 65–80
band; the last band applies after that range. Infant references are knowledge
only, not an infant drinking recommendation. The current profile UI remains
limited to ages 5–70.

Walking levels are **product groupings**, not medical thresholds. They compare
same-day recorded beverages to that day's target for descriptive insight only.
Unknown sensor data is not zero steps; historical days are used only when step,
drink-log, and weather records match. Daily step history is stored locally for
up to 90 days, starting when measurements are recorded; older days are never
reconstructed from a badge or a single saved total. The 30°C hot-weather context
is also a product threshold, not a physiological coefficient. Historical
weather comes from Open-Meteo using a user-selected, rounded location saved
locally; the server handles coordinates transiently and never logs or stores
them. The user can remove the saved location from Profile.

Weekly averages and progress use recorded days and disclose sample coverage.
Period comparisons use the same elapsed window and show each sample size.
Within-day gaps remain gaps between entries, not verified waking-hour gaps.
Do not infer sleep, missing drinks, grams of sugar, or a clinical diagnosis.

## Safety and backwards compatibility

Do not encourage rapid catch-up drinking or automatic increases, especially for
fluid restrictions or special conditions. Generic AKG pregnancy/lactation
additions are not applied automatically. Follow health-professional guidance.
Users can retain a manual target and disable reminders; do not collect
unnecessary diagnoses.

Legacy accepted step-target decisions remain stored for compatibility, but are
no longer applied to the target. Steps never add ml. This can change target-based
historical summaries; drink timestamps, types, amounts, and history are not
deleted or uploaded by this change.

The existing user-scheduled reminder system remains in place. The source
document's optional exercise-session tracking, snooze/quiet-hours extensions,
and learned reminder timing are not implemented by the core knowledge update.
