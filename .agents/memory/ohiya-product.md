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
