import { useEffect, useCallback } from 'react';

function getWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function useTelegram() {
  const webApp = getWebApp();

  useEffect(() => {
    if (webApp) {
      webApp.ready();
      webApp.expand();
    }
  }, [webApp]);

  const haptic = useCallback(
    (type: 'light' | 'medium' | 'heavy' = 'light') => {
      webApp?.HapticFeedback.impactOccurred(type);
    },
    [webApp],
  );

  const hapticNotification = useCallback(
    (type: 'success' | 'error' | 'warning') => {
      webApp?.HapticFeedback.notificationOccurred(type);
    },
    [webApp],
  );

  const showBackButton = useCallback(
    (callback: () => void) => {
      if (!webApp) return;
      webApp.BackButton.show();
      webApp.BackButton.onClick(callback);
      return () => {
        webApp.BackButton.offClick(callback);
        webApp.BackButton.hide();
      };
    },
    [webApp],
  );

  return {
    webApp,
    haptic,
    hapticNotification,
    showBackButton,
    colorScheme: webApp?.colorScheme ?? 'dark',
    platform: webApp?.platform ?? 'unknown',
  };
}
