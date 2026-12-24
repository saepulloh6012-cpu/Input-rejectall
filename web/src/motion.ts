// Titik asal menu: tengah tombol yang terakhir ditekan.
let asal: DOMRect | null = null;
document.addEventListener('click', e => { asal = (e.target as Element).closest('button')?.getBoundingClientRect() ?? asal; }, true);
document.addEventListener('touchstart', () => {}, { passive: true }); // agar :active berjalan di iOS

/** Panggil tepat setelah showModal(). offset* tidak terpengaruh animasi skala yang sedang berjalan. */
export function dariTombol(d: HTMLDialogElement) {
  if (!asal) return;
  const kiri = (innerWidth - d.offsetWidth) / 2;
  const atas = innerWidth >= 900 ? (innerHeight - d.offsetHeight) / 2 : innerHeight - d.offsetHeight;
  d.style.transformOrigin = `${asal.x + asal.width / 2 - kiri}px ${asal.y + asal.height / 2 - atas}px`;
}
