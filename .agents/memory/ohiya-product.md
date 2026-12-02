---
name: Ohiya product requirements
description: User-defined product scope, design source, and storage boundaries.
---

Ohiya! is a mobile drinking tracker. The user requested opening, splash, login, and the four footer menus already designed in their Ohiya Figma file. Preserve the user's design rather than replacing it with a new visual direction.

**Why:** The user stated that all four menu UI/UX designs are already theirs.

**How to apply:** Use the supplied Ohiya Figma design as the reference when implementing or extending screens.

Pengguna memilih dokumen Ohiya Hydration Knowledge Base dan kemudian secara eksplisit memilih angka AKG sebagai satu target pencatatan. Target tersimpan diganti bila usia/jenis kelamin cukup; data profil belum lengkap mempertahankan nilai saat ini. Langkah tetap konteks aktivitas tanpa tambahan ml.

**Why:** Pengguna memilih mengikuti dokumen, lalu secara sadar memilih menyamakan angka target dengan AKG setelah perbedaan cakupan air total (makanan+minuman) dan log minuman dijelaskan.

**How to apply:** Tampilkan sumber dan kelompok AKG dalam bagian target yang sama. Manual override tetap tersedia; langkah tidak mengubah ml; jangan simpulkan status hidrasi/dehidrasi dari log. Riwayat minum tidak dihapus, walau perubahan target AKG dapat mengubah ringkasan target historis.

Detailed hydration records should remain in the user's device memory, except for explicitly approved aggregate sharing. The user explicitly selected real Google login rather than a local profile without an online account.

**Why:** The original request says “Semua data disimpan dalam memory device user,” and the user chose “Login sungguhan dengan Google” when asked.

**How to apply:** Treat authentication as online identity. Keep detailed records separated by signed-in account and local; apply the limited Keluarga and analytics exceptions below, not general cloud synchronization.

The user requires GPS-based city lookup and current weather, temperature, humidity, and a weather icon on the home screen, considering this important for future development.

**Why:** The user explicitly identified these as part of their home-screen design and requested functional support.

**How to apply:** Preserve these requirements when extending the home screen; do not replace actual location and weather with fixed sample values.

Untuk Wawasan, pengguna meminta korelasi tingkat aktivitas jalan, minuman tercatat vs target, serta cuaca historis; jangan tampilkan angka langkah langsung atau menyimpulkan status hidrasi tubuh. Langkah lama yang tidak tersimpan tidak boleh direka. Lokasi perkiraan untuk arsip cuaca disimpan hanya di perangkat dan dapat dihapus dari Profil.

**Why:** Pengguna secara khusus meminta insight langkah-minum-cuaca dan memilih arsip cuaca berdasarkan lokasi perkiraan tersimpan setelah diberi tahu riwayat langkah dimulai dari sekarang.

**How to apply:** Cocokkan data per tanggal dan gunakan label relatif target, tidak menambah ml dari langkah/panas, serta tangani hari yang tidak memiliki semua sumber data tanpa menebak.

The body profile must include gender (Laki-laki/Perempuan), age (5–70 years), weight with Kg/Lbs, activity (Ringan/Sedang/Aktif), and exercise frequency (Tidak pernah/Jarang/Rutin). Gender, age, activity, and exercise frequency use dropdowns.

**Why:** The user explicitly specified these profile fields and choices.

**How to apply:** Keep these options and age limits when extending the local body profile.

The APK demo and Replit web preview use Satria without real Google login; the Replit web preview opens directly as Satria, while the APK keeps its mock Google button. Normal builds keep real authentication.

**Why:** The user approved a Satria demo without real login for the APK, then explicitly extended it to the Replit web preview.

**How to apply:** Keep demo mode limited to the APK demo profile and Replit development preview; preserve real authentication in normal builds and the admin dashboard. Label example Duta data clearly and never send demo membership, referral, or activity writes to the server.

For demo UI, omit the explanatory Duta and Keluarga banners and sample-username hint; retain labels attached to simulated commissions or transactions.

**Why:** The user said demo accounts do not need the three explanatory notices shown in the preview.

**How to apply:** Keep the demo screens uncluttered without hiding whether financial amounts are simulated.

The user selected both demo and real accounts for the Performa, Duta, steps, and Keluarga iteration. Keluarga connects family or friends by username and mutual approval to share hydration progress.

**Why:** The user chose “Demo dan akun sungguhan” after being told real Keluarga requires login and consent to send progress summaries to the server while detailed drink records remain local.

**How to apply:** Treat family progress sharing as an explicit, revocable aggregate-only exception to device-local storage. Do not upload detailed drinks, sugar choices, location, or body data for this feature; keep demo connections separate from real accounts.

The user wants Keluarga to show connected members rather than a personal achievement card, including username, today's volume, and last drink time. Family sharing is limited to the directly connected pair: sending and accepting a request each records that person's consent to share the daily summary and last-drink time with that one partner. The server retains only dates, daily total, target, and last-drink time for up to 14 days; detailed drinks, sugar, steps, location, and body data stay local. Disconnecting revokes pair access. Received nudges and push controls belong in Home's Notifications screen; sending a nudge remains on the connected member's card.

**Why:** The user explicitly chose pair-only visibility, aggregate plus last-drink-time sharing, and incoming push nudges in Home notifications.

**How to apply:** Show a clear consent disclosure when a request is sent or accepted; never reveal progress until both sides consent for that pair. Keep the demo connection local and never represent demo nudges as real push delivery.

Kartu Keluarga hanya menampilkan jumlah minum hari ini, terakhir minum, dan indikator pencapaian hari ini; tidak perlu grafik atau ringkasan tujuh hari.

**Why:** Pengguna meminta ringkasan harian yang simpel, bukan tujuh hari pencatatan.

**How to apply:** Jangan memakai data kemarin untuk mengisi hari tanpa catatan; cakupan berbagi dan retensi ringkasan tetap terpisah dari tampilan kartu.

Informasi panjang analitik pada Profil disembunyikan, bukan fitur analitiknya dimatikan. Pengiriman yang sudah diizinkan tetap berjalan; kontrol izin dan Kebijakan Privasi tetap tersedia.

**Why:** Pengguna mengklarifikasi: “Tidak dihapus tetapi hanya informasinya saja yang dihide. Jadi tetap analitik tetap berjalan.” Rencana yang disetujui mempertahankan perilaku berbasis izin.

**How to apply:** Jangan menafsirkan penyederhanaan tampilan sebagai izin mengaktifkan pelacakan diam-diam atau memperluas jenis data yang dikirim.

Pengguna menyetujui perluasan ringkasan analitik harian untuk dashboard bisnis: volume/target/jumlah, proporsi jenis minuman, distribusi jam WIB dan jeda dalam hari yang sama, gender, rentang umur, nama kota tanpa GPS, aktivitas, serta rutinitas olahraga.

**Why:** Pengguna memilih “Perluas ringkasan harian” setelah dijelaskan bahwa pengiriman mengikuti izin analitik terbaru, bukan seluruh riwayat rinci. Revenue dan komisi riil tetap tidak tersedia sampai ada sumber pembayaran terverifikasi.

**How to apply:** Minta pembaruan persetujuan saat cakupan berubah; hanya agregasikan catatan setelah izin baru. Jangan mengunggah timestamp persis, GPS, gula atau berat badan; pisahkan simulasi dari uang nyata, dan jangan membuat data historis buatan.
