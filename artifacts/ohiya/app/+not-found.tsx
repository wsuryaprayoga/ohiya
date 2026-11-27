import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette } from '@/constants/colors';
import { PrimaryButton, T } from '@/components/ui';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: palette.white, justifyContent: 'center', padding: 32 }}>
      <T w="medium" style={{ fontSize: 28 }}>Halaman tidak ditemukan</T>
      <T style={{ color: palette.gray, marginTop: 8, marginBottom: 24 }}>Sepertinya kamu tersesat. Yuk kembali ke awal.</T>
      <PrimaryButton label="Kembali" onPress={() => router.replace('/')} />
    </View>
  );
}
