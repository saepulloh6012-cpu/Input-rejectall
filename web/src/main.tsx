import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { migrate } from './db';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';
import './motion.css';

// Data dibaca dari IndexedDB, jadi query harus jalan juga saat offline
const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', staleTime: Infinity, retry: false }, mutations: { networkMode: 'always' } } });
registerSW({ immediate: true });
const root = createRoot(document.getElementById('root')!);
migrate().then(
  () => root.render(<StrictMode><QueryClientProvider client={client}><App /></QueryClientProvider></StrictMode>),
  e => root.render(<p className="login">Penyimpanan browser tidak bisa dibuka ({String(e)}). Data lama tidak diubah. Gunakan form versi HTML.</p>),
);
