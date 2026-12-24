import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

let terapkan: (() => void) | null = null;
const pendengar = new Set<() => void>();
const jalankan = registerSW({
  immediate: true,
  onNeedRefresh() { terapkan = () => void jalankan(true); pendengar.forEach(f => f()); },
  onRegisteredSW(_, reg) {
    // cek versi baru saat aplikasi dibuka lagi
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) reg?.update().catch(() => {}); });
  },
});
/** Fungsi untuk memperbarui, atau null bila belum ada versi baru. Tidak pernah memuat ulang sendiri. */
export const useUpdate = () => useSyncExternalStore(f => { pendengar.add(f); return () => { pendengar.delete(f); }; }, () => terapkan);
