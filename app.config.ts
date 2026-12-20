import { ConfigContext, ExpoConfig } from 'expo/config';
import { resolveGoogleServicesFile } from './scripts/android-google-services.cjs';

type PublicExtra = {
  nutritionApiUrl?: string;
  trainingApiUrl?: string;
  turnstileBridgeUrl?: string;
  termsUrl?: string;
  privacyUrl?: string;
  clientForgotPasswordUrl?: string;
  accountDeletionUrl?: string;
};

// EAS project of the app; OTA updates are served from its EAS Update URL.
const EAS_PROJECT_ID = '976b1686-1a7c-4a3e-ad91-d73485307973';

const resolveRequiredUrl = (
  envValue: string | undefined,
  configValue: string | undefined,
  envKey: 'EXPO_PUBLIC_NUTRITION_API_URL' | 'EXPO_PUBLIC_TRAINING_API_URL',
) => {
  const resolved = envValue?.trim() || configValue?.trim();

  if (!resolved) {
    throw new Error(
      `[Fitpilot-mobile] Missing ${envKey}. Configure both EXPO_PUBLIC_NUTRITION_API_URL and EXPO_PUBLIC_TRAINING_API_URL.`,
    );
  }

  return resolved.replace(/\/+$/, '');
};

const resolveOptionalValue = (
  envValue: string | undefined,
  configValue: string | undefined,
) => {
  const resolved = envValue?.trim() || configValue?.trim();
  return resolved || undefined;
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const appEnv = process.env.APP_ENV || 'development';
  const extra = (config.extra ?? {}) as PublicExtra;
  const googleServicesFile = resolveGoogleServicesFile(process.env, config.android?.googleServicesFile);
  const nutritionApiUrl = resolveRequiredUrl(
    process.env.EXPO_PUBLIC_NUTRITION_API_URL,
    extra.nutritionApiUrl,
    'EXPO_PUBLIC_NUTRITION_API_URL',
  );
  const trainingApiUrl = resolveRequiredUrl(
    process.env.EXPO_PUBLIC_TRAINING_API_URL,
    extra.trainingApiUrl,
    'EXPO_PUBLIC_TRAINING_API_URL',
  );
  const termsUrl = resolveOptionalValue(
    process.env.EXPO_PUBLIC_TERMS_URL,
    extra.termsUrl,
  );
  const privacyUrl = resolveOptionalValue(
    process.env.EXPO_PUBLIC_PRIVACY_URL,
    extra.privacyUrl,
  );
  const clientForgotPasswordUrl = resolveOptionalValue(
    process.env.EXPO_PUBLIC_CLIENT_FORGOT_PASSWORD_URL,
    extra.clientForgotPasswordUrl,
  );
  const accountDeletionUrl = resolveOptionalValue(
    process.env.EXPO_PUBLIC_ACCOUNT_DELETION_URL,
    extra.accountDeletionUrl,
  );
  const turnstileBridgeUrl = resolveOptionalValue(
    process.env.EXPO_PUBLIC_TURNSTILE_BRIDGE_URL,
    extra.turnstileBridgeUrl,
  );
  const isProd = appEnv === 'production';

  return {
    ...config,
    owner: 'fitpilot',
    name: 'FitPilot',
    slug: 'fitpilot-mobile',
    version: '2.0.0',
    orientation: 'portrait',
    icon: './assets/AppIcon.png',
    scheme: 'fitpilot',
    userInterfaceStyle: 'automatic',
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#060c18',
    },
    assetBundlePatterns: ['**/*'],
    // OTA updates (EAS Update). The runtime is a fingerprint of the native code, so an update
    // only reaches builds whose native side matches it; any native change needs a new build.
    // ios/ and android/ are committed: keep Expo.plist and AndroidManifest.xml in step with this.
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
    },
    ios: {
      // iOS 26 (Liquid Glass) usa el icono por capas de Icon Composer. En el proyecto nativo
      // (ios/FitPilot) conviven AppIcon.icon y Images.xcassets/AppIcon.appiconset con las
      // variantes de iOS 18 (assets/AppIcon.png, AppIcon-dark.png, AppIcon-tinted.png).
      // Fuentes del diseño: design/app-icon.
      icon: './design/app-icon/AppIcon.icon',
      supportsTablet: false,
      bundleIdentifier: 'com.fitpilot.mobile',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSHealthShareUsageDescription:
          'FitPilot lee datos de Salud y actividad para mostrar tu progreso de entrenamiento, nutrición y recuperación.',
        NSHealthUpdateUsageDescription:
          'FitPilot puede guardar en Salud los datos de actividad que elijas sincronizar para mantener actualizado tu historial de entrenamiento y progreso.',
        NSMicrophoneUsageDescription:
          'Allow $(PRODUCT_NAME) to record voice notes for chat.',
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: !isProd,
          NSAllowsLocalNetworking: !isProd,
        },
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundImage: './assets/adaptive-icon-background.png',
        monochromeImage: './assets/adaptive-icon-monochrome.png',
        backgroundColor: '#2563eb',
      },
      package: 'com.fitpilot.mobile',
      googleServicesFile,
      userInterfaceStyle: 'automatic',
      permissions: ['android.permission.POST_NOTIFICATIONS'],
    },
    web: {
      bundler: 'metro',
      output: 'static',
      favicon: './assets/favicon.png',
    },
    plugins: [
      './plugins/withDisableRoutingCapability',
      './plugins/withFitpilotHealth',
      './plugins/withReactNativeWorkletsGradlePath',
      'expo-dev-client',
      'expo-router',
      'expo-secure-store',
      'expo-asset',
      'expo-font',
      'expo-system-ui',
      'expo-document-picker',
      [
        'expo-audio',
        {
          microphonePermission:
            'Allow $(PRODUCT_NAME) to record voice notes for chat and the sound of your technique videos.',
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'Allow $(PRODUCT_NAME) to access your photos to choose your profile picture, progress photos and technique videos.',
          cameraPermission:
            'Allow $(PRODUCT_NAME) to use your camera for your profile picture, progress photos and technique videos.',
          microphonePermission:
            'Allow $(PRODUCT_NAME) to record voice notes for chat and the sound of your technique videos.',
        },
      ],
      [
        'expo-camera',
        {
          cameraPermission:
            'Allow $(PRODUCT_NAME) to use your camera for your profile picture, progress photos and technique videos.',
          microphonePermission:
            'Allow $(PRODUCT_NAME) to record voice notes for chat and the sound of your technique videos.',
        },
      ],
      [
        // Live calls with the copilot: microphone PCM and playback of Gemini's voice.
        // Calls run only in the foreground, so no background audio or service.
        'react-native-audio-api',
        {
          iosBackgroundMode: false,
          androidForegroundService: false,
          androidPermissions: ['android.permission.MODIFY_AUDIO_SETTINGS'],
          enableFFmpeg: false,
        },
      ],
      [
        'expo-notifications',
        {
          color: '#10b981',
          defaultChannel: 'default',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      ...config.extra,
      nutritionApiUrl,
      trainingApiUrl,
      turnstileBridgeUrl,
      termsUrl,
      privacyUrl,
      clientForgotPasswordUrl,
      accountDeletionUrl,
      appEnv,
    },
  };
};
