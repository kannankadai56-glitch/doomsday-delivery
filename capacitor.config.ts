import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.doomsday.delivery',
  appName: 'Doomsday Delivery',
  webDir: 'dist',
  server: {
    // http://localhost is still a secure context (the mic works) and it can reach ws:// servers on your LAN.
    // For a public release, host the server over https and switch this to 'https' with cleartext off.
    androidScheme: 'http',
    cleartext: true,
  },
};
export default config;
