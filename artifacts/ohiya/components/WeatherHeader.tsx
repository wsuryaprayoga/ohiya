import React, { useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useLocalWeather } from '@/hooks/useLocalWeather';
import { weatherCondition } from '@/lib/weather';
import { fmtTime } from '@/lib/hydration';
import { Dialog, Press, T } from './ui';

export function WeatherHeader({ name }: { name: string }) {
  const weather = useLocalWeather();
  const [consent, setConsent] = useState(false);
  const data = weather.data;
  const condition = data ? weatherCondition(data.weatherCode, data.isDay) : null;

  return (
    <View style={styles.root}>
      <View style={styles.greeting}>
        <T w="medium" style={styles.hello} numberOfLines={1}>
          Halo, <T w="medium" style={{ color: palette.blueBright }}>{name}!</T>
        </T>
        <Press testID="weather-location" disabled={weather.loading} onPress={() => data || weather.message ? void weather.refresh() : setConsent(true)} style={styles.city} accessibilityLabel={data?.city ? `Perbarui cuaca ${data.city}` : 'Aktifkan lokasi untuk cuaca'}>
          <MaterialCommunityIcons name="map-marker" color={palette.blue} size={19} />
          <T style={styles.cityText} numberOfLines={2}>{weather.loading ? 'Mencari…' : data?.city ?? (data ? 'Kota belum tersedia' : 'Lokasi')}</T>
        </Press>
      </View>
      {weather.loading ? (
        <View style={styles.conditions}><ActivityIndicator size="small" color={palette.blue} /><T style={styles.description}>Mencari lokasi dan cuaca…</T></View>
      ) : data && condition ? (
        <>
          <View style={styles.conditions}>
            <MaterialCommunityIcons name={condition.icon} size={30} color={palette.blueBright} />
            <T style={styles.description}>{Math.round(data.temperatureC)}°C · {Math.round(data.humidityPercent)}%</T>
            <T style={[styles.description, { flex: 1 }]}>{condition.label}</T>
            <Press testID="weather-refresh" onPress={() => void weather.refresh()} accessibilityLabel="Perbarui cuaca" style={styles.refresh}>
              <MaterialCommunityIcons name="refresh" size={20} color={palette.blue} />
            </Press>
          </View>
          <View style={styles.attribution}>
            <Press haptics={null} onPress={() => void Linking.openURL('https://open-meteo.com/')}><T style={styles.small}>Open-Meteo</T></Press>
            <T style={styles.small}> · </T>
            <Press haptics={null} onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}><T style={styles.small}>© OpenStreetMap</T></Press>
            <T style={styles.small}> · {fmtTime(new Date(data.observedAt).getTime())}</T>
          </View>
          {!data.city ? <T style={styles.hint}>Nama kota belum tersedia. Tekan lokasi untuk mencoba lagi.</T> : null}
        </>
      ) : (
        <Press testID="weather-enable" onPress={() => weather.message ? void weather.refresh() : setConsent(true)} style={styles.conditions}>
          <MaterialCommunityIcons name="weather-partly-cloudy" size={28} color={palette.blueBright} />
          <T style={[styles.description, { color: palette.blue }]}>{weather.message ? 'Coba lagi' : 'Aktifkan cuaca lokal'}</T>
        </Press>
      )}
      {weather.message ? <T style={styles.hint} accessibilityRole="alert">{weather.message}</T> : null}
      {weather.blocked && Platform.OS !== 'web' ? (
        <Press testID="weather-settings" onPress={() => void weather.openSettings()} style={{ paddingVertical: 8 }}><T style={{ color: palette.blue, fontSize: 13 }}>Buka Pengaturan</T></Press>
      ) : null}
      <Dialog
        visible={consent}
        title="Cuaca di sekitarmu"
        message="Ohiya! memakai lokasi saat ini untuk mencari kota dan cuaca. Koordinat dibulatkan (sekitar 1 km), lalu dikirim melalui server Ohiya! ke Open-Meteo dan OpenStreetMap. Lokasi tidak disimpan atau dilacak di latar belakang. Catatan minum dan profil tubuh tetap di perangkat."
        confirmLabel="Izinkan lokasi"
        cancelLabel="Nanti"
        onCancel={() => setConsent(false)}
        onConfirm={() => { setConsent(false); void weather.refresh(); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 18 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hello: { fontSize: 28, flex: 1, color: palette.navy },
  city: { flexDirection: 'row', alignItems: 'center', maxWidth: '40%', minHeight: 40, gap: 2 },
  cityText: { fontSize: 12, color: palette.gray, flexShrink: 1 },
  conditions: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40 },
  description: { color: palette.gray, fontSize: 13 },
  refresh: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  attribution: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  small: { fontSize: 10, color: palette.gray },
  hint: { fontSize: 12, lineHeight: 17, marginTop: 4, color: palette.gray },
});
