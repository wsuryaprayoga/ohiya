import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    priority: Notifications.AndroidNotificationPriority.HIGH,
  }),
});

export async function familyNotificationPermissionGranted(): Promise<boolean> {
  return Platform.OS !== 'web' && (await Notifications.getPermissionsAsync()).granted;
}

export async function requestFamilyPushToken(askPermission = true): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error('Notifikasi push keluarga hanya tersedia di aplikasi Android/iOS.');
  }
  if (Constants.appOwnership === 'expo') {
    throw new Error('Push tidak tersedia di Expo Go Android. Gunakan build APK Ohiya terbaru.');
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('family-nudges', {
      name: 'Pengingat Keluarga',
      description: 'Pengingat minum dari koneksi Keluarga Ohiya.',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      sound: 'default',
      enableVibrate: true,
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && askPermission) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(permission.canAskAgain
      ? 'Izin notifikasi belum diberikan. Nudge tidak akan berbunyi.'
      : 'Izin notifikasi diblokir. Aktifkan Ohiya di Pengaturan perangkat.');
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('Project ID Expo belum tersedia. Push belum dapat diaktifkan.');
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch {
    throw new Error('Perangkat belum dapat didaftarkan ke Expo Push. Coba lagi setelah build terbaru terpasang.');
  }
}
