import React from 'react';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, T } from '@/components/ui';
import { palette } from '@/constants/colors';

type GuideTopic = 'syarat' | 'starter-pack';

const content: Record<GuideTopic, {
  eyebrow: string; title: string; intro: string; sections: { title: string; body: string }[];
}> = {
  syarat: {
    eyebrow: 'PROGRAM DUTA',
    title: 'Syarat Duta dan Pendaftaran',
    intro: 'Baca ringkasan berikut sebelum mengaktifkan keanggotaan simulasi.',
    sections: [
      {
        title: 'Cara mendaftar',
        body: 'Masuk ke Ohiya, buka menu Duta, lalu pilih “Jadi Duta”. Kode pengajak bersifat opsional dan hanya dapat dimasukkan saat pendaftaran pertama. Kode hanya berlaku bila berasal dari Duta dengan keanggotaan simulasi aktif. Perpanjangan tidak mengubah pengajak.',
      },
      {
        title: 'Persetujuan aktivitas',
        body: 'Pendaftaran Duta saat ini meminta persetujuan untuk menyimpan tanggal terakhir kamu mencatat minum. Ohiya tidak mengirim jenis minuman, volume, atau isi catatan. Tanggal digunakan untuk menghitung aktivitas rekrutan dalam tujuh hari terakhir; sponsor hanya melihat jumlah dan persentase gabungan.',
      },
      {
        title: 'Biaya dan masa aktif',
        body: 'Tarif yang tampil adalah Rp30.000 per bulan dalam simulasi. Kode QR aktivasi hanyalah gambar contoh: jangan transfer. Aktivasi tidak menagih uang; status premium maupun masa aktif yang tampil juga simulasi.',
      },
      {
        title: 'Komisi yang ditampilkan',
        body: 'Aturan simulasi saat ini: rekrutan langsung Rp10.000 pada periode langganan pertama, lalu Rp5.000 per periode pada bulan ke-2 sampai ke-12. Jaringan tingkat kedua Rp2.000 per periode pada bulan ke-1 sampai ke-6. Angka mengikuti periode langganan simulasi, bukan janji pendapatan.',
      },
      {
        title: 'Belum ada pembayaran nyata',
        body: 'Saldo dan komisi Duta belum dapat dicairkan dan tidak ada uang yang dipindahkan. Tidak ada jaminan hasil, hadiah, atau penghasilan dari bergabung atau membagikan kode.',
      },
    ],
  },
  'starter-pack': {
    eyebrow: 'LANGKAH AWAL',
    title: 'Starter Pack Duta',
    intro: 'Mulai dengan memahami produknya, lalu bagikan informasi secara jujur dan tanpa paksaan.',
    sections: [
      {
        title: '1. Kenali Ohiya',
        body: 'Coba pencatatan hidrasi, takaran minuman, riwayat dan wawasan, serta pengingat yang tersedia. Jelaskan pengalaman menggunakan fitur apa adanya; hindari klaim kesehatan atau hasil yang tidak dijanjikan aplikasi.',
      },
      {
        title: '2. Siapkan kode Duta',
        body: 'Setelah keanggotaan Duta simulasi aktif, temukan kode referral di kartu “Kode Duta kamu”. Pastikan kode terbaca dengan benar. Sebelum aktif, kode contoh demo tidak dapat dipakai untuk referral.',
      },
      {
        title: '3. Bagikan dengan sukarela',
        body: 'Ceritakan fungsi aplikasi dan bagikan kode hanya kepada orang yang memang tertarik. Pendaftaran teman tetap pilihan mereka; kode pengajak opsional dan hanya bisa dipakai saat mereka pertama kali mendaftar Duta.',
      },
      {
        title: '4. Terangkan batasannya',
        body: 'Sampaikan bahwa tarif langganan, status premium, dan nominal komisi yang tampil masih simulasi. Referral dapat dicatat, tetapi tidak ada pembayaran atau pencairan nyata. Jangan menjanjikan pendapatan, hadiah, atau hasil tertentu.',
      },
      {
        title: '5. Jaga privasi',
        body: 'Jangan meminta kata sandi, catatan hidrasi, data tubuh, atau informasi pribadi orang lain. Hanya tanggal aktivitas terakhir yang diminta dalam persetujuan Duta; data minum rinci tetap tersimpan di perangkat masing-masing.',
      },
    ],
  },
};

export default function DutaGuideScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const guide = topic === 'starter-pack' ? content['starter-pack'] : content.syarat;
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: topPad, paddingBottom: Math.max(insets.bottom, 34) + 24 }]} showsVerticalScrollIndicator={false}>
        <Press testID="duta-guide-back" accessibilityLabel="Kembali ke halaman Duta" onPress={() => router.replace('/(tabs)/duta')} style={styles.back}>
          <Feather name="arrow-left" size={19} color={palette.blueDeep} />
          <T w="medium" style={styles.backText}>Kembali ke Duta</T>
        </Press>
        <View style={styles.heading}>
          <View style={styles.mark}><Feather name={topic === 'starter-pack' ? 'package' : 'clipboard'} size={21} color={palette.blueDeep} /></View>
          <T w="medium" style={styles.eyebrow}>{guide.eyebrow}</T>
          <T w="semibold" style={styles.title}>{guide.title}</T>
          <T style={styles.intro}>{guide.intro}</T>
        </View>

        <View style={styles.notice}>
          <Feather name="info" size={17} color={palette.blueDeep} />
          <T w="medium" style={styles.noticeText}>Tarif, status premium, dan nominal komisi yang ditampilkan masih simulasi. Belum ada pembayaran atau pencairan uang.</T>
        </View>

        {guide.sections.map((section, index) => (
          <View key={section.title} style={styles.section}>
            <View style={styles.sectionNumber}><T w="medium" style={styles.sectionNumberText}>{index + 1}</T></View>
            <View style={styles.sectionCopy}>
              <T w="medium" style={styles.sectionTitle}>{section.title}</T>
              <T style={styles.sectionBody}>{section.body}</T>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 20, gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 42, paddingRight: 10 },
  backText: { color: palette.blueDeep, fontSize: 14 },
  heading: { backgroundColor: palette.mist, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: palette.mistBorder },
  mark: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  eyebrow: { fontSize: 10, color: palette.blueDeep, letterSpacing: 1.1 },
  title: { fontSize: 25, lineHeight: 31, color: palette.navy, marginTop: 3 },
  intro: { fontSize: 14, color: palette.gray, lineHeight: 21, marginTop: 7 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: palette.mistBorder, backgroundColor: palette.white },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19, color: palette.blueDeep },
  section: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16, borderRadius: 17, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line },
  sectionNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  sectionNumberText: { color: palette.blueDeep, fontSize: 13 },
  sectionCopy: { flex: 1, gap: 5 },
  sectionTitle: { fontSize: 16, color: palette.ink },
  sectionBody: { fontSize: 13, lineHeight: 20, color: palette.gray },
});
