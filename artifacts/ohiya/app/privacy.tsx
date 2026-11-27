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
    body: 'Isi catatan hidrasi, jumlah minum, berat badan, usia, jenis kelamin, dan preferensi aplikasi disimpan di perangkat ini dan dipisahkan berdasarkan akun yang masuk. Detail tersebut tidak dikirim ke server Ohiya!. Menghapus catatan dari Profil menghapus catatan hidrasi; pengaturan tetap tersimpan.',
  },
  {
    title: 'Akun dan proses masuk',
    body: 'Ohiya! menggunakan Google melalui Clerk untuk proses masuk. Informasi yang diperlukan untuk autentikasi diproses oleh layanan tersebut sesuai kebijakan privasinya.',
  },
  {
    title: 'Lokasi dan cuaca',
    body: 'Jika kamu memilih mengaktifkan cuaca, Ohiya! meminta lokasi saat aplikasi digunakan. Koordinat dibulatkan untuk perkiraan area sekitar 1 km dan dikirim ke layanan Ohiya! untuk mencari nama kota, cuaca, suhu, serta kelembapan. Permintaan diteruskan ke Open-Meteo dan OpenStreetMap. Ohiya! tidak menyimpan lokasi tersebut. Kamu dapat menolak izin lokasi; pencatatan minum tetap dapat digunakan.',
  },
  {
    title: 'Program Duta dan status aktivitas',
    body: 'Jika kamu mendaftar Duta dan menyetujui berbagi status aktivitas, server menyimpan ID akun, hubungan referral dua tingkat, periode langganan simulasi, dan hanya tanggal terakhir mencatat dalam zona waktu WIB. Tidak ada isi atau jumlah minum yang dikirim. Tanggal ini digunakan untuk menghitung persentase rekrutan dan jaringan yang mencatat dalam tujuh hari terakhir; pengguna lain hanya melihat jumlah dan persentase gabungan, bukan tanggal atau catatan pribadimu. QR dan komisi Duta saat ini hanya simulasi, bukan transaksi atau saldo yang dapat dicairkan.',
  },
  {
    title: 'Penyimpanan dan penghapusan',
    body: 'Data hidrasi disimpan secara lokal, bukan melalui sinkronisasi cloud. Menghapus semua catatan menghapus riwayat hidrasi, sedangkan menghapus aplikasi juga dapat menghapus data lokal yang tersimpan di perangkat. Tindakan tersebut tidak menghapus hubungan referral, periode langganan simulasi, atau tanggal aktivitas Duta yang sudah tercatat di server.',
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
