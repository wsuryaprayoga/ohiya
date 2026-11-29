import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { palette } from '@/constants/colors';
import { useAppIdentity } from '@/context/AppIdentityContext';

export default function SsoCallback() {
  const { isLoaded, isSignedIn } = useAppIdentity();
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white }}>
        <ActivityIndicator color={palette.blue} />
      </View>
    );
  }
  return <Redirect href={isSignedIn ? '/home' : '/login'} />;
}
