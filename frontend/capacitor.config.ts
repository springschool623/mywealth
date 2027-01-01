import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vn.mywealth.app',
  appName: 'MyWealth',
  webDir: 'dist',
  server: {
    url: 'https://mywealth-taupe.vercel.app',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: ['mywealth-taupe.vercel.app', '*.vercel.app'],
  },
  android: {
    backgroundColor: '#0f172a',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0f172a',
      overlaysWebView: false,
    },
  },
};

export default config;
