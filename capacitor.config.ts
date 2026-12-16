import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App nativo (Android) que embala o mesmo app web. Existe para o que o navegador não deixa:
 * GPS e contador de passos funcionando com a tela bloqueada ou o app em segundo plano.
 * Gere o build web com `npm run build:android` (base "/") antes do `npx cap sync`.
 */
const config: CapacitorConfig = {
  appId: 'app.elrise',
  appName: 'El Rise',
  webDir: 'dist',
  backgroundColor: '#05040D',
  android: {
    // Exigido pelo plugin de GPS em segundo plano: sem isso as atualizações param após ~5 min.
    useLegacyBridge: true,
  },
}

export default config
