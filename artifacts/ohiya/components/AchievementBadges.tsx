import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Press } from '@/components/ui';
import { achievements, type AchievementStats } from '@/lib/achievements';

const artwork = [
  [require('@/assets/badges/first-drop.png'), require('@/assets/badges/first-drop-locked.png')],
  [require('@/assets/badges/hydro-hero.png'), require('@/assets/badges/hydro-hero-locked.png')],
  [require('@/assets/badges/7-day-flow.png'), require('@/assets/badges/7-day-flow-locked.png')],
  [require('@/assets/badges/consistency-master.png'), require('@/assets/badges/consistency-master-locked.png')],
  [require('@/assets/badges/buddy-drop.png'), require('@/assets/badges/buddy-drop-locked.png')],
  [require('@/assets/badges/hydro-connector.png'), require('@/assets/badges/hydro-connector-locked.png')],
  [require('@/assets/badges/hydro-legend.png'), require('@/assets/badges/hydro-legend-locked.png')],
  [require('@/assets/badges/first-steps.png'), require('@/assets/badges/first-steps-locked.png')],
  [require('@/assets/badges/active-walker.png'), require('@/assets/badges/active-walker-locked.png')],
  [require('@/assets/badges/step-champion.png'), require('@/assets/badges/step-champion-locked.png')],
];

export function AchievementBadges({ stats, isDemo, onDetails }: {
  stats: AchievementStats;
  isDemo: boolean;
  onDetails: (info: { title: string; message: string }) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.carousel}
      accessibilityLabel="Daftar badge achievement"
    >
      {achievements(stats).map((badge, index) => (
        <Press
          key={badge.id}
          testID={`achievement-${badge.id}`}
          accessibilityLabel={`${badge.name}. ${badge.requirement}. ${badge.earned ? 'Tercapai' : 'Belum tercapai'}`}
          haptics="light"
          scaleTo={0.95}
          style={styles.item}
          onPress={() => onDetails({
            title: badge.name,
            message: `${badge.requirement}.\n\n${badge.earned ? 'Tercapai' : 'Belum tercapai'}${badge.value === null
              ? ' — data Duta belum tersedia.'
              : ` · ${badge.value.toLocaleString('id-ID')} / ${badge.target.toLocaleString('id-ID')} ${badge.unit}.`}${
              index >= 4 && index <= 6 && isDemo ? '\nJumlah rekrutan pada akun demo adalah simulasi.' : ''}`,
          })}
        >
          <Image
            source={artwork[index][badge.earned ? 0 : 1]}
            style={styles.image}
            contentFit="contain"
            accessibilityIgnoresInvertColors
            transition={150}
          />
        </Press>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  carousel: { alignItems: 'center', gap: 8, paddingRight: 12 },
  item: { width: 76, alignItems: 'center', justifyContent: 'center' },
  image: { width: 68, height: 82, aspectRatio: 340 / 410 },
});
