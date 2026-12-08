import { Capacitor, registerPlugin } from '@capacitor/core';
import { getStepsForDate, getTodayStr, saveStepsForDate } from './storage';

const StepCounterNative = registerPlugin('StepCounter');

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getStepSensorStatus() {
  if (!isNativeAndroid()) {
    return {
      native: false,
      sensorAvailable: false,
      permissionGranted: false,
      sensorType: 'web-fallback',
      steps: getStepsForDate(getTodayStr()),
    };
  }
  try {
    const info = await StepCounterNative.getTodaySteps();
    if (typeof info?.steps === 'number') {
      saveStepsForDate(getTodayStr(), info.steps, 'sensor');
    }
    return {
      native: true,
      sensorAvailable: !!info?.sensorAvailable,
      permissionGranted: !!info?.permissionGranted,
      sensorType: info?.sensorType || 'hardware',
      steps: typeof info?.steps === 'number' ? info.steps : getStepsForDate(getTodayStr()),
    };
  } catch (e) {
    console.warn('StepCounter status error:', e);
    return {
      native: true,
      sensorAvailable: false,
      permissionGranted: false,
      sensorType: 'error',
      steps: getStepsForDate(getTodayStr()),
      error: e?.message || 'Sensor unavailable',
    };
  }
}

export async function requestStepPermissionAndStart() {
  if (!isNativeAndroid()) {
    return { granted: false, native: false };
  }
  const perm = await StepCounterNative.requestPermission();
  if (perm?.granted) {
    const res = await StepCounterNative.startListening();
    if (typeof res?.steps === 'number') {
      saveStepsForDate(getTodayStr(), res.steps, 'sensor');
    }
    return { granted: true, native: true, ...res };
  }
  return { granted: false, native: true };
}

export async function startStepListening(onUpdate) {
  if (!isNativeAndroid()) return () => {};

  let listenerHandle = null;
  try {
    const perm = await StepCounterNative.checkPermission();
    if (perm?.granted) {
      const startRes = await StepCounterNative.startListening();
      if (typeof startRes?.steps === 'number') {
        saveStepsForDate(getTodayStr(), startRes.steps, 'sensor');
        onUpdate?.(startRes.steps, startRes);
      }
      listenerHandle = await StepCounterNative.addListener('stepCountChanged', (data) => {
        if (typeof data?.steps === 'number') {
          saveStepsForDate(getTodayStr(), data.steps, 'sensor');
          onUpdate?.(data.steps, data);
        }
      });
    }
  } catch (e) {
    console.warn('startStepListening error:', e);
  }

  return () => {
    listenerHandle?.remove?.();
    if (isNativeAndroid()) {
      StepCounterNative.stopListening().catch(() => {});
    }
  };
}
