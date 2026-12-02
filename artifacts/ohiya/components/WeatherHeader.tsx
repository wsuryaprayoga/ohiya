import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useLocalWeather } from '@/hooks/useLocalWeather';
import { weatherCondition } from '@/lib/weather';
import { hotWeatherContext } from '@/lib/hydration-knowledge';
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
      <View style={styles.dateWeatherRow}>
        <T style={styles.date} numberOfLines={1}>{date}</T>
        {weather.loading ? (
          <View style={styles.weatherInline} accessibilityLabel="Memuat cuaca">
            <ActivityIndicator size="small" color={palette.blue} />
            <T style={styles.weatherValue}>Cuaca</T>
          </View>
        ) : data && condition ? (
          <Press
            testID="weather-refresh"
            onPress={() => void weather.refresh()}
            accessibilityLabel={`Perbarui cuaca ${data.city ?? ''}: ${condition.label}, ${Math.round(data.temperatureC)} derajat, kelembapan ${Math.round(data.humidityPercent)} persen`}
            style={styles.weatherInline}
          >
            <MaterialCommunityIcons name={condition.icon} size={19} color={palette.blueBright} />
            <T style={styles.weatherValue}>{Math.round(data.temperatureC)}° · {Math.round(data.humidityPercent)}%</T>
          </Press>
        ) : (
          <Press
            testID="weather-enable"
            onPress={() => weather.message ? void weather.refresh() : setConsent(true)}
            accessibilityLabel={weather.message ? 'Coba lagi memuat cuaca' : 'Aktifkan cuaca lokal'}
            style={styles.weatherInline}
          >
            <MaterialCommunityIcons name="weather-partly-cloudy" size={19} color={palette.blueBright} />
            <T style={styles.weatherValue}>{weather.message ? 'Coba lagi' : 'Cuaca'}</T>
          </Press>
        )}
      </View>
      <View style={styles.localControls}>
        <Press testID="weather-location" disabled={weather.loading} onPress={() => data || weather.message ? void weather.refresh() : setConsent(true)} style={[styles.contextItem, styles.city]} accessibilityLabel={data?.city ? `Perbarui cuaca ${data.city}` : 'Aktifkan lokasi untuk cuaca'}>
          <MaterialCommunityIcons name="map-marker" color={palette.blue} size={19} />
          <T style={styles.cityText} numberOfLines={1}>{weather.loading ? 'Mencari…' : data?.city ?? (data ? 'Kota belum tersedia' : 'Lokasi')}</T>
        </Press>
        {stepsControl ? <View style={[styles.contextItem, styles.stepsItem]}>{stepsControl}</View> : null}
      </View>
      {!data?.city && data ? <T style={styles.hint}>Nama kota belum tersedia. Tekan lokasi untuk mencoba lagi.</T> : null}
      {weather.message ? <T style={styles.hint} accessibilityRole="alert">{weather.message}</T> : null}
      {data && hotWeatherContext(data.temperatureC) ? <T style={styles.hint}>{hotWeatherContext(data.temperatureC)}</T> : null}
      {weather.blocked && Platform.OS !== 'web' ? (
        <Press testID="weather-settings" onPress={() => void weather.openSettings()} style={{ paddingVertical: 8 }}><T style={{ color: palette.blue, fontSize: 13 }}>Buka Pengaturan</T></Press>
      ) : null}
      <Dialog
        visible={consent}
        title="Cuaca di sekitarmu"
        message="Ohiya! memakai lokasi saat ini untuk mencari kota dan cuaca. Koordinat dibulatkan (sekitar 1 km), dikirim melalui server Ohiya! ke Open-Meteo dan OpenStreetMap, lalu disimpan di perangkat untuk mengambil cuaca historis. Koordinat tidak disimpan di server atau dilacak di latar belakang. Hapus lokasi tersimpan dari Profil."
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
  dateWeatherRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  date: { flex: 1, minWidth: 0, fontSize: 13, color: palette.gray },
  weatherInline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 32, borderRadius: 12, backgroundColor: palette.mist, paddingHorizontal: 9 },
  weatherValue: { fontSize: 11.5, color: palette.gray },
  localControls: { flexDirection: 'row', gap: 8, marginTop: 5, marginBottom: 4 },
  contextItem: { flex: 1, minWidth: 0, backgroundColor: palette.mist, borderRadius: 12, paddingHorizontal: 8, minHeight: 38, justifyContent: 'center' },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cityText: { flex: 1, fontSize: 12, color: palette.gray },
  stepsItem: { alignItems: 'flex-start' },
  hint: { fontSize: 12, lineHeight: 17, marginTop: 4, color: palette.gray },
});
