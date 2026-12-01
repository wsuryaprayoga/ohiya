import { Platform } from 'react-native';
import { NativeModule, requireNativeModule } from 'expo';

export interface BackgroundStepsState {
  enabled: boolean;
  running: boolean;
  steps: number;
  day: string;
}

declare class OhiyaStepsBackgroundModule extends NativeModule<Record<string, never>> {
  getState: (userId: string) => BackgroundStepsState;
  start: (userId: string, initialSteps: number) => Promise<void>;
  stop: (userId: string, day: string, currentSteps: number) => Promise<void>;
}

function getNativeModule() {
  if (Platform.OS !== 'android') return null;
  return requireNativeModule<OhiyaStepsBackgroundModule>('OhiyaStepsBackground');
}

export function getBackgroundStepsState(userId: string): BackgroundStepsState | null {
  return getNativeModule()?.getState(userId) ?? null;
}

export async function startBackgroundSteps(userId: string, initialSteps: number) {
  const module = getNativeModule();
  if (!module) throw new Error('Background step tracking is only available on Android.');
  await module.start(userId, initialSteps);
  return module.getState(userId);
}

export async function stopBackgroundSteps(userId: string, day: string, currentSteps: number) {
  const module = getNativeModule();
  if (!module) return null;
  await module.stop(userId, day, currentSteps);
  return module.getState(userId);
}
