import { useEffect, useRef, useState } from 'react';
import type { LocalRec } from '../db';

/** Dashboard yang sudah ada ("Dashboard (1).html"), diisi temuan dari IndexedDB. */
export default function Dashboard({ records, plant }: { records: LocalRec[]; plant: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [top] = useState(() => document.querySelector('header')?.offsetHeight ?? 64);
  useEffect(() => {
    // muat ulang datanya saja, filter yang dipilih tetap
    (ref.current?.contentWindow as (Window & { reload?: (force: boolean) => void }) | null)?.reload?.(true);
  }, [records]);
  return <iframe ref={ref} name={plant} id="dash" title="Dashboard" src={`${import.meta.env.BASE_URL}dashboard.html#app`} allowFullScreen style={{ top, height: `calc(100% - ${top}px - var(--nav))` }} />;
}
