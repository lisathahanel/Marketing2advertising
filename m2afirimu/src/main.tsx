import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import type { BeforeInstallPromptEvent } from './hooks/usePWAInstall';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    window.__deferredPWAInstallPrompt = event as BeforeInstallPromptEvent;
  });

  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
