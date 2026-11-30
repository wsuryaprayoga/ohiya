import { Redirect } from 'expo-router';

export default function LegacyInsights() {
  return <Redirect href={{ pathname: '/performa', params: { tab: 'wawasan' } }} />;
}
