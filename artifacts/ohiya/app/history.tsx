import { Redirect } from 'expo-router';

export default function LegacyHistory() {
  return <Redirect href={{ pathname: '/performa', params: { tab: 'riwayat' } }} />;
}
