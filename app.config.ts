import type { ExpoConfig } from 'expo/config';

const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;

const config: ExpoConfig = {
  name: 'Illam',
  slug: 'illam',
  version: '1.0.2',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'illam',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.prashanth.spmansion',
    supportsTablet: true,
  },
  android: {
    package: 'com.prashanth.spmansion',
    // Raise this with every release, or phones refuse the update.
    versionCode: 3,
    // Tenant data must not be copied into the phone's cloud backup.
    allowBackup: false,
    adaptiveIcon: {
      backgroundColor: '#0F2A2E',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: '#0F2A2E', image: './assets/images/splash-icon.png', imageWidth: 140 }],
    ['expo-notifications', { icon: './assets/images/notification-icon.png', color: '#FFB938' }],
    ['expo-image-picker', {
      photosPermission: 'Illam uses your photos to attach tenant pictures and ID proofs.',
      cameraPermission: 'Illam uses the camera to photograph tenants and ID proofs.',
      microphonePermission: false,
    }],
    '@react-native-community/datetimepicker',
    // The rent widget is drawn with Android components, so iPhone builds leave it out.
    ...(process.env.EAS_BUILD_PLATFORM === 'ios'
      ? []
      : ([['expo-widgets', {
          enableAndroid: true,
          widgets: [{
            name: 'RentWidget',
            displayName: 'Upcoming rent',
            description: 'Who owes rent now and in the next 7 days',
            android: { targetCellWidth: 4, targetCellHeight: 2, initialLayout: './src/widget/rent-widget.android.tsx' },
          }],
        }]] as [string, unknown][])),
    // The iOS plugin throws without a URL scheme, and Android does not need it.
    ...(iosUrlScheme
      ? ([['@react-native-google-signin/google-signin', { iosUrlScheme }]] as [string, unknown][])
      : []),
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
