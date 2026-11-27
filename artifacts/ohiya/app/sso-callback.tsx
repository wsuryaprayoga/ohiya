import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { palette } from '@/constants/colors';

export default function SsoCallback() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white }}>
        <ActivityIndicator color={palette.blue} />
      </View>
    );
  }
  return <Redirect href={isSignedIn ? '/home' : '/login'} />;
}
