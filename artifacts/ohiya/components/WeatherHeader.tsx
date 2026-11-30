import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useLocalWeather } from '@/hooks/useLocalWeather';
import { weatherCondition } from '@/lib/weather';
import { Dialog, Press, T } from './ui';

export function WeatherHeader({ name, date, stepsControl }: { name: string; date: string; stepsControl?: React.ReactNode }) {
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
      </View>
      <T style={styles.date}>{date}</T>
      <View style={styles.localControls}>
        <Press testID="weather-location" disabled={weather.loading} onPress={() => data || weather.message ? void weather.refresh() : setConsent(true)} style={[styles.contextItem, styles.city]} accessibilityLabel={data?.city ? `Perbarui cuaca ${data.city}` : 'Aktifkan lokasi untuk cuaca'}>
          <MaterialCommunityIcons name="map-marker" color={palette.blue} size={19} />
          <T style={styles.cityText} numberOfLines={1}>{weather.loading ? 'Mencari…' : data?.city ?? (data ? 'Kota belum tersedia' : 'Lokasi')}</T>
        </Press>
        {stepsControl ? <View style={[styles.contextItem, styles.stepsItem]}>{stepsControl}</View> : null}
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
  greeting: { flexDirection: 'row', alignItems: 'center' },
  hello: { fontSize: 28, flex: 1, color: palette.navy },
  date: { fontSize: 13, color: palette.gray, marginTop: 4, marginBottom: 6 },
  localControls: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  contextItem: { flex: 1, minWidth: 0, backgroundColor: palette.mist, borderRadius: 12, paddingHorizontal: 8, minHeight: 38, justifyContent: 'center' },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cityText: { flex: 1, fontSize: 12, color: palette.gray },
  stepsItem: { alignItems: 'flex-start' },
  conditions: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40 },
  description: { color: palette.gray, fontSize: 13 },
  refresh: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 12, lineHeight: 17, marginTop: 4, color: palette.gray },
});
