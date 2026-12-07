import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.luancarvalho.homegymcoach',
  appName: 'Home Gym Coach',
  webDir: 'dist',
  android: {
    backgroundColor: '#0B1120',
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#10B981',
    },
    CapacitorUpdater: {
      autoUpdate: false,
    },
  },
};

export default config;
