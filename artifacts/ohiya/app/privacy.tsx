import React from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { Press, T } from '@/components/ui';

const SECTIONS = [
  {
    title: 'Catatan minum dan profil tubuh',
    body: 'Catatan hidrasi rinci (jenis minuman, takaran, jam persis, dan pilihan gula), berat badan, usia persis, jumlah langkah, dan preferensi aplikasi tetap disimpan di perangkat dan dipisahkan berdasarkan akun. Jika kamu mengaktifkan Keluarga atau analitik, ringkasan terbatas dikirim sesuai cakupan yang kamu setujui di bawah. Menghapus catatan dari Profil menghapus catatan hidrasi lokal; pengaturan tetap tersimpan.',
  },
  {
    title: 'Akun dan proses masuk',
    body: 'Ohiya! menggunakan Google melalui Clerk untuk proses masuk. Informasi yang diperlukan untuk autentikasi diproses oleh layanan tersebut sesuai kebijakan privasinya.',
  },
  {
    title: 'Lokasi dan cuaca',
    body: 'Jika kamu mengaktifkan cuaca, lokasi saat digunakan dibulatkan untuk perkiraan sekitar 1 km dan diteruskan melalui Ohiya! ke Open-Meteo dan OpenStreetMap. Titik perkiraan disimpan di perangkat untuk mengambil cuaca historis; koordinat tidak disimpan di server atau dilacak di latar belakang. Hapus lokasi tersimpan dari bagian Privasi & data di Profil. Hanya jika kamu menyetujui analitik terbaru, nama kota dari cuaca dapat masuk ringkasan analitik hari itu; koordinat perangkat tidak masuk analitik. Kota yang tidak tersedia tidak ditebak. Menolak lokasi tidak menghalangi pencatatan minum.',
  },
  {
    title: 'Langkah dan rekomendasi minum',
    body: 'Jika kamu mengizinkan akses aktivitas fisik, Ohiya! membaca jumlah langkah dari sensor perangkat dan menyimpan total harian di perangkat untuk insight. Di Android, langkah hanya dihitung saat aplikasi terbuka kecuali layanan hitung langkah di background diaktifkan. Riwayat langkah dan keputusan target disimpan di perangkat saja dan tidak dikirim ke server.',
  },
  {
    title: 'Keluarga (opsional, dapat dicabut)',
    body: 'Keluarga memakai username unik yang kamu pilih; koneksi hanya terbentuk jika kedua pihak menyetujui permintaan, dan pencarian hanya mencocokkan username persis. Mengirim atau menerima permintaan berarti menyetujui berbagi khusus dengan pasangan itu: server menyimpan ringkasan 14 hari terakhir berupa tanggal, total mililiter, target harian, dan jam minum terakhir. Anggota lain tidak dapat melihat data pasangan ini. Tidak dikirim: jenis minuman, gula, catatan rinci, langkah, lokasi, profil tubuh, atau email. Putuskan koneksi untuk menghentikan berbagi dan menghapus ringkasan yang tidak lagi diperlukan.',
  },
  {
    title: 'Pengiriman notifikasi Keluarga',
    body: 'Nudge dapat dikirim kepada koneksi Keluarga yang sudah diterima. Expo Push memproses token perangkat untuk meneruskan pengingat umum, tanpa username atau isi catatan hidrasi di pesan notifikasi. Bunyi mengikuti pengaturan notifikasi, mode senyap, dan Jangan Ganggu perangkat. Notifikasi push dapat dimatikan dari halaman Notifikasi. Mode demo hanya menyimulasikan nudge di perangkat ini.',
  },
  {
    title: 'Program Duta dan status aktivitas',
    body: 'Jika kamu mendaftar Duta dan menyetujui berbagi status aktivitas, server menyimpan ID akun, hubungan referral dua tingkat, periode langganan simulasi, dan hanya tanggal terakhir mencatat dalam zona waktu WIB. Untuk program Duta tidak ada isi atau jumlah minum yang dikirim. Tanggal ini digunakan untuk menghitung persentase rekrutan dan jaringan yang mencatat dalam tujuh hari terakhir; pengguna lain hanya melihat jumlah dan persentase gabungan, bukan tanggal atau catatan pribadimu. QR dan komisi Duta saat ini hanya simulasi, bukan transaksi atau saldo yang dapat dicairkan. Penarikan simulasi menyimpan nominal, waktu, status, nama bank contoh, dan 4 digit contoh yang ditampilkan tersamarkan; tidak ada nomor rekening lengkap yang diminta dan tidak ada uang yang dipindahkan.',
  },
  {
    title: 'Analitik opsional',
    body: 'Analitik bersifat opsional untuk usia 18 tahun ke atas. Setelah izin versi terbaru, aplikasi mengirim ringkasan harian dari catatan setelah izin: total ml, target, jumlah minum, jumlah dan volume per jenis minuman, distribusi per jam WIB, serta jumlah dan total durasi jeda antarminum dalam hari yang sama. Jeda dikelompokkan menurut jam awal, tanpa timestamp persis dan tanpa jeda lintas hari. Segmen yang dikirim: gender, rentang umur (bukan umur persis), nama kota dari cuaca jika tersedia, tingkat aktivitas, dan rutinitas olahraga; juga tanggal, platform, dan versi aplikasi. Catatan rinci, gula, berat badan, langkah, nama, email, dan GPS tidak dimuat dalam ringkasan. ID akun digunakan untuk memeriksa izin; ringkasan memakai ID acak. Admin hanya menerima gabungan, bukan riwayat individu. Izin lama perlu diperbarui untuk cakupan ini; tidak ada pengiriman ulang catatan sebelum izin baru. Retensi 180 hari; mencabut izin menghentikan pengiriman dan menghapus analitik terkait. Mode demo tidak mengirim analitik.',
  },
  {
    title: 'Penyimpanan dan penghapusan',
    body: 'Catatan minum rinci dan riwayat langkah hingga 90 hari tetap lokal; titik perkiraan cuaca tersimpan sampai kamu menghapusnya dari Profil. Ringkasan Keluarga dan analitik hanya disimpan sesuai izin masing-masing. Status izin analitik disimpan pada akun agar pengiriman dan pencabutan dapat diperiksa; riwayat izin dan audit admin disimpan hingga 365 hari. Menghapus catatan minum menghapus riwayat minum lokal, sedangkan mencabut izin Analitik menghapus seluruh ringkasan analitik server. Menghapus aplikasi dapat menghapus penyimpanan lokal tetapi tidak otomatis mencabut izin atau menghapus hubungan referral dan periode langganan simulasi di server.',
  },
] as const;

export default function PrivacyPolicy() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: topPad, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 20) + 20 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Press testID="privacy-back" accessibilityLabel="Kembali" onPress={() => router.back()} style={styles.back}>
            <Feather name="arrow-left" size={20} color={palette.navy} />
          </Press>
          <T w="medium" style={styles.title}>Kebijakan Privasi</T>
        </View>
        <T style={styles.intro}>Ringkasan tentang data yang digunakan Ohiya! dan pilihan yang kamu miliki.</T>
        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <T w="medium" style={styles.sectionTitle}>{section.title}</T>
            <T style={styles.body}>{section.body}</T>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: palette.mist },
  title: { fontSize: 25, color: palette.navy },
  intro: { marginTop: 12, fontSize: 14, lineHeight: 21, color: palette.gray },
  section: { marginTop: 22 },
  sectionTitle: { fontSize: 16, color: palette.ink, marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 21, color: palette.gray },
});
