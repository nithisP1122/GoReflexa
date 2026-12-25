import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.goreflexa.app',
  appName: 'GoReflexa',
  webDir: 'public',
  server: {
    url: 'https://app.goreflexa.com',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      'app.goreflexa.com',
      'api.goreflexa.com',
      'goreflexa.com'
    ]
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
    backgroundColor: '#F5F0E6'
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_goreflexa',
      iconColor: '#174F4B',
      sound: 'tone_reflexa_pulse.wav'
    }
  }
};

export default config;
