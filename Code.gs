/**
 * Penyimpan foto reject di Google Drive Anda. Dipakai server di Vercel.
 * Pasang di https://script.google.com, ganti KUNCI, lalu Deploy sebagai Web app
 * (Execute as: Me, Who has access: Anyone). Langkah lengkap ada di MIGRASI.md.
 */
const KUNCI = 'GANTI-DENGAN-KUNCI-ACAK';
const FOLDER = 'Foto Reject';

/** Jalankan sekali dari editor (tombol Run) untuk memberi izin Drive. */
function siapkan() {
  Logger.log('Folder foto: ' + folder().getUrl());
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (KUNCI.length < 16 || KUNCI.indexOf('GANTI') === 0) return balas({ error: 'KUNCI di Code.gs belum diganti (minimal 16 karakter)' });
    if (b.kunci !== KUNCI) return balas({ error: 'Kunci salah' });
    if (b.aksi === 'cek') return balas({ ok: true, folder: folder().getName() });
    if (b.aksi === 'simpan') return balas({ id: simpan(b.nama, b.mime, b.isi) });
    if (b.aksi === 'ambil') return balas(ambil(b.id));
    return balas({ error: 'Aksi tidak dikenal' });
  } catch (x) {
    return balas({ error: String(x && x.message || x) });
  }
}

function balas(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function folder() {
  const ada = DriveApp.getFoldersByName(FOLDER);
  return ada.hasNext() ? ada.next() : DriveApp.createFolder(FOLDER);
}

/** Nama file sama = kiriman ulang: kembalikan file yang sudah ada, jangan menggandakan. */
function simpan(nama, mime, isi) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);
  try {
    const f = folder();
    const ada = f.getFilesByName(nama);
    if (ada.hasNext()) return ada.next().getId();
    return f.createFile(Utilities.newBlob(Utilities.base64Decode(isi), mime, nama)).getId();
  } finally {
    kunci.releaseLock();
  }
}

/** Hanya file di dalam folder foto yang boleh dibaca. */
function ambil(id) {
  const file = DriveApp.getFileById(id);
  const tujuan = folder().getId();
  const induk = file.getParents();
  while (induk.hasNext()) {
    if (induk.next().getId() === tujuan) return { isi: Utilities.base64Encode(file.getBlob().getBytes()) };
  }
  return { error: 'File bukan bagian dari folder foto' };
}
