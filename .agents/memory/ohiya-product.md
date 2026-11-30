---
name: Ohiya product requirements
description: User-defined product scope, design source, and storage boundaries.
---

Ohiya! is a mobile drinking tracker. The user requested opening, splash, login, and the four footer menus already designed in their Ohiya Figma file. Preserve the user's design rather than replacing it with a new visual direction.

**Why:** The user stated that all four menu UI/UX designs are already theirs.

**How to apply:** Use the supplied Ohiya Figma design as the reference when implementing or extending screens.

All hydration data should remain in the user's device memory. The user explicitly selected real Google login rather than a local profile without an online account.

**Why:** The original request says “Semua data disimpan dalam memory device user,” and the user chose “Login sungguhan dengan Google” when asked.

**How to apply:** Treat authentication as online identity, but do not add cloud storage or synchronization for hydration records without asking. Keep local records separated by signed-in account.

The user requires GPS-based city lookup and current weather, temperature, humidity, and a weather icon on the home screen, considering this important for future development.

**Why:** The user explicitly identified these as part of their home-screen design and requested functional support.

**How to apply:** Preserve these requirements when extending the home screen; do not replace actual location and weather with fixed sample values.

The body profile must include gender (Laki-laki/Perempuan), age (5–70 years), weight with Kg/Lbs, activity (Ringan/Sedang/Aktif), and exercise frequency (Tidak pernah/Jarang/Rutin). Gender, age, activity, and exercise frequency use dropdowns.

**Why:** The user explicitly specified these profile fields and choices.

**How to apply:** Keep these options and age limits when extending the local body profile.

The APK demo uses Satria without real Google login; the Google button is a mockup. Duta UI must also appear for this demo account.

**Why:** The user approved bypassing login for the APK demo only and explicitly requested Duta UI on that account.

**How to apply:** Preserve real authentication in normal builds and the admin dashboard. Label example Duta data clearly and never send demo membership, referral, or activity writes to the server.

The user selected both demo and real accounts for the Performa, Duta, steps, and Keluarga iteration. Keluarga connects family or friends by username and mutual approval to share daily and weekly hydration progress.

**Why:** The user chose “Demo dan akun sungguhan” after being told real Keluarga requires login and consent to send progress summaries to the server while detailed drink records remain local.

**How to apply:** Treat family progress sharing as an explicit, revocable aggregate-only exception to device-local storage. Do not upload detailed drinks, sugar choices, location, or body data for this feature; keep demo connections separate from real accounts.

The user wants Keluarga to show connected members rather than a personal achievement card, including username, today's volume, and last drink time. Nudge should notify even when the receiving app is closed.

**Why:** The user explicitly requested the family-focused layout and selected “Meski aplikasi tertutup” for nudge behavior.

**How to apply:** Keep detailed logs local; last drink time needs a separate, mutual, revocable opt-in. Demo has one clearly marked sample connection and local nudge simulation only; never represent demo nudges as real push delivery.
