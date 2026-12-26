// Salin temuan ke sheet "Data" lewat Apps Script. Susunan kolom mengikuti view rekap_temuan.
const ANGKA = ['Berat', 'Total Berat', 'Jumlah Pipa Reject', 'Harga', 'Total Harga'];
const idTemuan = r => `${r.jenis}-${r.uid.replace(/-/g, '').slice(0, 8)}`;

/** Kirim satu gelombang baris yang belum tertulis. Aman diulang: script menimpa baris ber-ID sama. */
export async function kirimSheet(pool, script, ms = 8000, batas = 50) {
  const antre = (await pool.query("SELECT uid, rev, status, data->>'jenis' AS jenis FROM records WHERE rev > sheet_rev ORDER BY rev LIMIT $1", [batas])).rows;
  if (antre.length) {
    const ids = antre.filter(r => r.status !== 'Dihapus').map(idTemuan);
    const q = await pool.query('SELECT * FROM rekap_temuan WHERE "ID_Temuan" = ANY($1)', [ids]);
    const kepala = q.fields.map(f => f.name);
    const baris = q.rows.map(r => kepala.map(k => (r[k] === null ? '' : ANGKA.includes(k) ? Number(r[k]) : r[k])));
    await script({ aksi: 'tulis', kepala, baris, hapus: antre.filter(r => r.status === 'Dihapus').map(idTemuan) }, ms);
    // yang berubah selagi dikirim punya rev lebih baru, jadi tetap menunggu
    await pool.query('UPDATE records SET sheet_rev = v.rev FROM unnest($1::text[], $2::bigint[]) AS v(uid, rev) WHERE records.uid = v.uid', [antre.map(r => r.uid), antre.map(r => r.rev)]);
  }
  const sisa = +(await pool.query('SELECT count(*) FROM records WHERE rev > sheet_rev')).rows[0].count;
  return { terkirim: antre.length, sisa };
}
