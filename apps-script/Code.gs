/**
 * Penghubung aplikasi Temuan Reject dengan Google Sheet dan Google Drive Anda.
 * Pasang dari Google Sheet: Ekstensi → Apps Script, tempel seluruh file ini,
 * lalu Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Link /exec ditempel di aplikasi: masuk sebagai Teknisi → Setting.
 */
const KUNCI = 'GANTI-DENGAN-KUNCI-ACAK';
const FOLDER = 'Foto Reject';
const SHEET_DATA = 'Data';
const SHEET_MASTER = 'Master';
const SHEET_DEFECT = 'Jenis_defect';

/** Jalankan sekali dari editor (tombol Run) untuk memberi izin. */
function siapkan() {
  Logger.log('Folder foto: ' + folder().getUrl());
  const s = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log('Spreadsheet: ' + (s ? s.getName() : 'tidak ada (pasang lewat Ekstensi → Apps Script di Sheet)'));
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (KUNCI.length < 16 || KUNCI.indexOf('GANTI') === 0) return balas({ error: 'KUNCI di Code.gs belum diganti (minimal 16 karakter)' });
    if (b.kunci !== KUNCI) return balas({ error: 'Kunci salah' });
    if (b.aksi === 'cek') {
      const s = SpreadsheetApp.getActiveSpreadsheet();
      return balas({ ok: true, folder: folder().getName(), sheet: s ? s.getName() : '' });
    }
    if (b.aksi === 'simpan') return balas({ id: simpan(b.nama, b.mime, b.isi) });
    if (b.aksi === 'ambil') return balas(ambil(b.id));
    if (b.aksi === 'tulis') return balas(tulis(b.kepala, b.baris, b.hapus));
    if (b.aksi === 'master') return balas({ master: baca(SHEET_MASTER), defect: baca(SHEET_DEFECT) });
    return balas({ error: 'Aksi tidak dikenal' });
  } catch (x) {
    return balas({ error: String(x && x.message || x) });
  }
}

function balas(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function buku() {
  const s = SpreadsheetApp.getActiveSpreadsheet();
  if (!s) throw new Error('Script tidak dipasang dari Google Sheet (Ekstensi → Apps Script)');
  return s;
}

/** Seluruh isi sheet termasuk judul. Sheet yang tidak ada dianggap kosong. */
function baca(nama) {
  const s = buku().getSheetByName(nama);
  return s && s.getLastRow() ? s.getDataRange().getValues() : [];
}

/** Teks dari HP tidak boleh menjadi rumus, dan nomor panjang tetap tersimpan sebagai teks. */
function sel(v) {
  if (typeof v !== 'string') return v;
  const t = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(v);
  if (t) return new Date(+t[3], +t[1] - 1, +t[2]);
  return /^[=+\-@\t\r]/.test(v) || /^\d{2,}$/.test(v) ? "'" + v : v;
}

/** Tambah atau timpa baris menurut ID_Temuan; kolom dicocokkan lewat judul, kolom lain tidak disentuh. */
function tulis(kepala, baris, hapus) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);
  try {
    const s = buku().getSheetByName(SHEET_DATA) || buku().insertSheet(SHEET_DATA);
    const judul = s.getLastColumn() ? s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); }) : [];
    const baru = kepala.filter(function (k) { return judul.indexOf(k) < 0; });
    if (baru.length) {
      s.getRange(1, judul.length + 1, 1, baru.length).setValues([baru]);
      Array.prototype.push.apply(judul, baru);
    }
    const kolomId = judul.indexOf('ID_Temuan');
    const idMasuk = kepala.indexOf('ID_Temuan');
    const ids = s.getLastRow() > 1 ? s.getRange(2, kolomId + 1, s.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    baris.forEach(function (b) {
      let n = ids.indexOf(String(b[idMasuk]));
      if (n < 0) n = ids.push(String(b[idMasuk])) - 1;
      const rentang = s.getRange(n + 2, 1, 1, judul.length);
      const isi = rentang.getValues()[0];
      const rumus = rentang.getFormulas()[0];
      rumus.forEach(function (f, i) { if (f) isi[i] = f; });
      kepala.forEach(function (k, i) { isi[judul.indexOf(k)] = sel(b[i]); });
      rentang.setValues([isi]);
    });
    (hapus || []).map(function (id) { return ids.indexOf(String(id)); })
      .filter(function (n) { return n >= 0; })
      .sort(function (a, b) { return b - a; })
      .forEach(function (n) { s.deleteRow(n + 2); });
    return { ok: true };
  } finally {
    kunci.releaseLock();
  }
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
