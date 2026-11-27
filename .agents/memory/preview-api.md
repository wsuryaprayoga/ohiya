---
name: Expo preview API transport
description: Why browser and native API authentication need different transport in this private preview.
---

Keep Expo web API calls on the browser's own origin using relative API paths and Clerk cookies. Only native clients should use an absolute API domain and an explicit bearer token.

**Why:** In this private preview, the Expo browser hostname and the general development hostname differ. Cross-origin browser calls reached the API only as OPTIONS preflights and never completed their GETs for the user, although synthetic browser tests and server checks had passed. Same-origin requests restored actual dashboard GET responses. Passing CORS checks alone did not prove that the private preview access gate and cookies worked.

**How to apply:** Verify the real request origin and cookie-based authenticated GET when changing client networking. Do not treat a synthetic test with auth overrides as proof of the user's browser transport, and do not add bearer-token handling to web to work around cookie failures.
