/**
 * E-EBTAQ Penguji — API JSON Google Apps Script (Versi Final Lengkap)
 * Sumber data: Salinan Spreadsheet E-EBTAQ
 * ID: 1uxXlre2hVrflXr5rzHYif4yKZSGyN33RYDFs9QsbX4s
 *
 * Keamanan Login:
 * - Kolom KATA SANDI di sheet USER MANAGER TIDAK dikirim lewat doGet.
 * - Verifikasi login (token QR atau user+pass manual) diproses di server (doPost action=login).
 * - Ganti isi kolom KATA SANDI dengan token acak panjang agar aman untuk dicetak sebagai QR di stopmap penguji / kartu Admin.
 */

const PENGUJI_SPREADSHEET_ID = '1uxXlre2hVrflXr5rzHYif4yKZSGyN33RYDFs9QsbX4s';
const PENGUJI_SUBJECTS = ['Fashohah', 'Tartil', 'Gharib', 'Tajwid', 'DDH', 'SSP', 'Sholat', 'Wudhu'];
const ACTIVE_WAVE_KEY = 'EBTAQ_ACTIVE_WAVE';

function getPengujiSS_() {
  return SpreadsheetApp.openById(PENGUJI_SPREADSHEET_ID);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readUserManager_() {
  const ss = getPengujiSS_();
  const userSheet = ss.getSheetByName('USER MANAGER');
  const users = [];
  if (userSheet && userSheet.getLastRow() > 1) {
    const uRows = userSheet.getDataRange().getValues();
    const uHead = uRows[0].map(h => String(h || '').trim().toUpperCase());
    const iUser = uHead.indexOf('USER') >= 0 ? uHead.indexOf('USER') : 2;
    const iPass = uHead.indexOf('KATA SANDI') >= 0 ? uHead.indexOf('KATA SANDI') : (uHead.indexOf('PASS') >= 0 ? uHead.indexOf('PASS') : 3);
    const iNama = uHead.indexOf('NAMA') >= 0 ? uHead.indexOf('NAMA') : 4;
    const iLevel = uHead.indexOf('LEVEL') >= 0 ? uHead.indexOf('LEVEL') : 5;
    for (let r = 1; r < uRows.length; r++) {
      const u = String(uRows[r][iUser] || '').trim();
      if (!u) continue;
      users.push({
        user: u,
        pass: String(uRows[r][iPass] || '').trim(),
        nama: String(uRows[r][iNama] || u).trim(),
        level: String(uRows[r][iLevel] || u).trim()
      });
    }
  }
  return users;
}

function doGetPengujiApi(e) {
  const api = (e && e.parameter && e.parameter.api) || '';
  if (api !== 'penguji_init') {
    return jsonOut_({ ok: false, success: false, error: 'Endpoint tidak dikenali. Gunakan ?api=penguji_init' });
  }

  try {
    const ss = getPengujiSS_();

    // 1. BIO (Kolom index 12 / M dipakai sebagai beritaAcara)
    const bioSheet = ss.getSheetByName('BIO');
    const participants = [];
    if (bioSheet && bioSheet.getLastRow() > 1) {
      const bRows = bioSheet.getDataRange().getValues();
      for (let r = 1; r < bRows.length; r++) {
        const row = bRows[r];
        const id = String(row[1] || '').trim();
        const nama = String(row[2] || '').trim();
        if (!id || !nama) continue;
        const tglRaw = row[5];
        const tglStr = tglRaw instanceof Date
          ? Utilities.formatDate(tglRaw, Session.getScriptTimeZone() || 'Asia/Jakarta', 'dd/MM/yyyy')
          : String(tglRaw || '').trim();
        participants.push({
          noUrut: String(row[0] || '').trim(),
          id: id,
          nama: nama,
          lp: String(row[3] || '').trim(),
          tempatLahir: String(row[4] || '').trim(),
          tanggalLahir: tglStr,
          bin: String(row[6] || '').trim(),
          binti: String(row[7] || '').trim(),
          foto: String(row[8] || '').trim(),
          lembaga: String(row[9] || '').trim(),
          beritaAcara: String(row[12] || '').trim(),
          gelombang: String(row[14] || '').trim(),
          shift: String(row[15] || '').trim()
        });
      }
    }

    // 2. LEMBAGA
    const lembSheet = ss.getSheetByName('LEMBAGA');
    const lembaga = [];
    if (lembSheet && lembSheet.getLastRow() > 1) {
      const lRows = lembSheet.getDataRange().getValues();
      for (let r = 1; r < lRows.length; r++) {
        const row = lRows[r];
        const tpqId = String(row[1] || '').trim();
        if (!tpqId) continue;
        lembaga.push({
          tpqId: tpqId,
          korcam: String(row[2] || '').trim(),
          namaTpq: String(row[3] || '').trim(),
          kepala: String(row[4] || '').trim(),
          hp: String(row[5] || '').trim(),
          alamat: String(row[6] || '').trim(),
          gel: String(row[7] || '').trim(),
          shift: String(row[8] || '').trim()
        });
      }
    }

    // 3. Nilai 8 mata uji
    const grades = {};
    PENGUJI_SUBJECTS.forEach(subj => {
      grades[subj] = {};
      const sh = ss.getSheetByName(subj);
      if (!sh || sh.getLastRow() < 2) return;
      const rows = sh.getDataRange().getValues();
      const head = rows[0].map(h => String(h || '').trim());
      const iId = head.findIndex(h => h.toUpperCase() === 'ID PESERTA' || h.toUpperCase() === 'ID');
      const iTotal = head.findIndex(h => h.toUpperCase().indexOf('TOTAL') >= 0);
      const iStatus = head.findIndex(h => h.toUpperCase() === 'STATUS');
      if (iId < 0) return;

      for (let r = 1; r < rows.length; r++) {
        const pid = String(rows[r][iId] || '').trim();
        if (!pid) continue;
        const scores = {};
        for (let c = 0; c < head.length; c++) {
          if (c === iId || c === iTotal || c === iStatus) continue;
          const v = rows[r][c];
          if (v !== '' && !isNaN(Number(v))) scores[head[c]] = Number(v);
        }
        grades[subj][pid] = {
          subject: subj,
          id: pid,
          scores: scores,
          total: iTotal >= 0 ? (Number(rows[r][iTotal]) || 0) : 0,
          status: iStatus >= 0 ? String(rows[r][iStatus] || 'FREE').trim() : 'FREE',
          isDirect: false
        };
      }
    });

    const activeWave = PropertiesService.getScriptProperties().getProperty(ACTIVE_WAVE_KEY) || '';

    // CATATAN KEAMANAN: USER MANAGER / KATA SANDI tidak dikirim ke browser di sini!
    return jsonOut_({
      ok: true,
      success: true,
      spreadsheetId: PENGUJI_SPREADSHEET_ID,
      activeWave: activeWave,
      participants: participants,
      lembaga: lembaga,
      grades: grades
    });
  } catch (err) {
    return jsonOut_({ ok: false, success: false, error: err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');

    // Aksi 0: Verifikasi Login Server-Side (QR Token ATAU Manual User+Pass)
    if (body.action === 'login') {
      const users = readUserManager_();
      const token = String(body.token || '').trim();
      let matched = null;
      if (token) {
        matched = users.find(u => u.pass && u.pass === token);
      } else {
        const uname = String(body.user || '').trim().toLowerCase();
        const upass = String(body.pass || '');
        matched = users.find(u => u.user.toLowerCase() === uname && u.pass === upass);
      }
      if (!matched) {
        return jsonOut_({ ok: false, success: false, error: token ? 'QR Login tidak dikenali atau sudah dicabut.' : 'Username atau kata sandi salah.' });
      }
      return jsonOut_({
        ok: true,
        success: true,
        session: { user: matched.user, nama: matched.nama, level: matched.level }
      });
    }


    // Aksi 0b: Admin - Ambil daftar akun USER MANAGER (khusus level ADMIN)
    if (body.action === 'listUsers') {
      const users = readUserManager_();
      const reqUser = String(body.requester || '').trim().toLowerCase();
      const caller = users.find(u => u.user.toLowerCase() === reqUser && String(u.level).toUpperCase() === 'ADMIN');
      if (!caller) {
        return jsonOut_({ ok: false, success: false, error: 'Akses ditolak: hanya ADMIN.' });
      }
      return jsonOut_({ ok: true, success: true, users: users });
    }

    // Aksi 0c: Admin - Edit Nama, Level, & Kata Sandi / Token di USER MANAGER
    if (body.action === 'saveUser') {
      const users = readUserManager_();
      const reqUser = String(body.requester || '').trim().toLowerCase();
      const caller = users.find(u => u.user.toLowerCase() === reqUser && String(u.level).toUpperCase() === 'ADMIN');
      if (!caller) {
        return jsonOut_({ ok: false, success: false, error: 'Akses ditolak: hanya ADMIN.' });
      }
      const targetUser = String(body.user || '').trim();
      const newPass = String(body.pass || '').trim();
      if (!targetUser || !newPass) {
        return jsonOut_({ ok: false, success: false, error: 'Username dan sandi/token wajib diisi.' });
      }
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName('USER MANAGER');
      if (!sh) return jsonOut_({ ok: false, success: false, error: 'Sheet USER MANAGER tidak ditemukan.' });
      const rows = sh.getDataRange().getValues();
      const head = rows[0].map(h => String(h || '').trim().toUpperCase());
      const iUser = head.indexOf('USER') >= 0 ? head.indexOf('USER') : 2;
      const iPass = head.indexOf('KATA SANDI') >= 0 ? head.indexOf('KATA SANDI') : 3;
      const iNama = head.indexOf('NAMA') >= 0 ? head.indexOf('NAMA') : 4;
      const iLevel = head.indexOf('LEVEL') >= 0 ? head.indexOf('LEVEL') : 5;
      for (let r = 1; r < rows.length; r++) {
        if (String(rows[r][iUser] || '').trim().toLowerCase() === targetUser.toLowerCase()) {
          const rowNum = r + 1;
          sh.getRange(rowNum, iPass + 1).setValue(newPass);
          if (body.nama !== undefined) sh.getRange(rowNum, iNama + 1).setValue(String(body.nama));
          if (body.level !== undefined) sh.getRange(rowNum, iLevel + 1).setValue(String(body.level));
          return jsonOut_({ ok: true, success: true, user: targetUser });
        }
      }
      return jsonOut_({ ok: false, success: false, error: 'Akun ' + targetUser + ' tidak ditemukan.' });
    }

    // Aksi 1: Simpan Gelombang Aktif
    if (body.action === 'setActiveWave') {
      const wave = String(body.activeWave || '').trim();
      PropertiesService.getScriptProperties().setProperty(ACTIVE_WAVE_KEY, wave);
      return jsonOut_({ ok: true, success: true, activeWave: wave });
    }

    // Aksi 2: Edit Data Lembaga
    if (body.action === 'saveLembaga') {
      const tpqId = String(body.tpqId || '').trim();
      if (!tpqId) return jsonOut_({ ok: false, success: false, error: 'TPQID wajib diisi.' });
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName('LEMBAGA');
      if (!sh) return jsonOut_({ ok: false, success: false, error: 'Sheet LEMBAGA tidak ditemukan.' });
      const rows = sh.getDataRange().getValues();
      for (let r = 1; r < rows.length; r++) {
        if (String(rows[r][1] || '').trim() === tpqId) {
          sh.getRange(r + 1, 3, 1, 7).setValues([[
            body.korcam || '',
            body.namaTpq || '',
            body.kepala || '',
            body.hp || '',
            body.alamat || '',
            body.gel || '',
            body.shift || ''
          ]]);
          return jsonOut_({ ok: true, success: true, tpqId: tpqId });
        }
      }
      return jsonOut_({ ok: false, success: false, error: 'TPQID ' + tpqId + ' tidak ditemukan.' });
    }

    // Aksi 3: Edit Identitas Peserta (BIO) berdasarkan ID Peserta
    if (body.action === 'savePeserta') {
      const pid = String(body.id || '').trim();
      if (!pid) return jsonOut_({ ok: false, success: false, error: 'ID Peserta wajib diisi.' });
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName('BIO');
      if (!sh) return jsonOut_({ ok: false, success: false, error: 'Sheet BIO tidak ditemukan.' });
      const rows = sh.getDataRange().getValues();
      for (let r = 1; r < rows.length; r++) {
        if (String(rows[r][1] || '').trim() === pid) {
          const rowNum = r + 1;
          if (body.nama !== undefined) sh.getRange(rowNum, 3).setValue(String(body.nama));
          if (body.lp !== undefined) sh.getRange(rowNum, 4).setValue(String(body.lp));
          if (body.lembaga !== undefined) sh.getRange(rowNum, 10).setValue(String(body.lembaga));
          if (body.beritaAcara !== undefined) sh.getRange(rowNum, 13).setValue(String(body.beritaAcara));
          if (body.gelombang !== undefined) sh.getRange(rowNum, 15).setValue(String(body.gelombang));
          if (body.shift !== undefined) sh.getRange(rowNum, 16).setValue(String(body.shift));
          return jsonOut_({ ok: true, success: true, id: pid });
        }
      }
      return jsonOut_({ ok: false, success: false, error: 'ID Peserta ' + pid + ' tidak ditemukan.' });
    }

    // Aksi 4: Simpan Nilai Ujian
    if (body.action === 'saveGrade') {
      const subj = String(body.subject || '').trim();
      const pid = String(body.id || '').trim();
      if (!PENGUJI_SUBJECTS.includes(subj) || !pid) {
        return jsonOut_({ ok: false, success: false, error: 'Mata uji atau ID peserta tidak valid.' });
      }
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName(subj);
      if (!sh) return jsonOut_({ ok: false, success: false, error: 'Sheet "' + subj + '" tidak ditemukan.' });

      const data = sh.getDataRange().getValues();
      const head = data[0].map(h => String(h || '').trim());
      const iId = head.findIndex(h => h.toUpperCase() === 'ID PESERTA' || h.toUpperCase() === 'ID');
      const iNama = head.findIndex(h => h.toUpperCase().indexOf('NAMA') >= 0);
      const iTotal = head.findIndex(h => h.toUpperCase().indexOf('TOTAL') >= 0);
      const iStatus = head.findIndex(h => h.toUpperCase() === 'STATUS');
      if (iId < 0) return jsonOut_({ ok: false, success: false, error: 'Kolom ID Peserta tidak ditemukan di sheet ' + subj });

      let targetRow = -1;
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][iId] || '').trim() === pid) {
          targetRow = r + 1;
          break;
        }
      }
      const rowValues = targetRow > 0 ? sh.getRange(targetRow, 1, 1, head.length).getValues()[0] : new Array(head.length).fill('');
      rowValues[iId] = pid;
      if (iNama >= 0 && body.nama) rowValues[iNama] = body.nama;
      if (body.scores && typeof body.scores === 'object') {
        Object.keys(body.scores).forEach(k => {
          const colIdx = head.indexOf(k);
          if (colIdx >= 0) rowValues[colIdx] = body.scores[k];
        });
      }
      if (iTotal >= 0) rowValues[iTotal] = Number(body.total) || 0;
      if (iStatus >= 0) rowValues[iStatus] = String(body.status || 'FREE').trim();
      if (targetRow > 0) sh.getRange(targetRow, 1, 1, head.length).setValues([rowValues]);
      else sh.appendRow(rowValues);

      return jsonOut_({ ok: true, success: true, saved: { subject: subj, id: pid, total: body.total, status: body.status } });
    }


    // Aksi 4b: Reset / Hapus Status & Nilai Peserta di 1 Mata Uji agar kembali Netral (khusus ADMIN)
    if (body.action === 'resetGrade') {
      const users = readUserManager_();
      const reqUser = String(body.requester || '').trim().toLowerCase();
      const caller = users.find(u => u.user.toLowerCase() === reqUser && String(u.level).toUpperCase() === 'ADMIN');
      if (!caller) {
        return jsonOut_({ ok: false, success: false, error: 'Akses ditolak: hanya ADMIN.' });
      }
      const subj = String(body.subject || '').trim();
      const pid = String(body.id || '').trim();
      if (!PENGUJI_SUBJECTS.includes(subj) || !pid) {
        return jsonOut_({ ok: false, success: false, error: 'Mata uji atau ID peserta tidak valid.' });
      }
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName(subj);
      if (!sh || sh.getLastRow() < 2) {
        return jsonOut_({ ok: true, success: true, deleted: false, subject: subj, id: pid });
      }
      const data = sh.getDataRange().getValues();
      const head = data[0].map(h => String(h || '').trim());
      const iId = head.findIndex(h => h.toUpperCase() === 'ID PESERTA' || h.toUpperCase() === 'ID');
      if (iId < 0) return jsonOut_({ ok: false, success: false, error: 'Kolom ID Peserta tidak ditemukan di sheet ' + subj });
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][iId] || '').trim() === pid) {
          sh.deleteRow(r + 1);
          return jsonOut_({ ok: true, success: true, deleted: true, subject: subj, id: pid });
        }
      }
      return jsonOut_({ ok: true, success: true, deleted: false, subject: subj, id: pid });
    }

    // Aksi 5: Ambil Pesan Internal & Broadcast (sheet PESAN otomatis dibuat jika belum ada)
    if (body.action === 'listMessages') {
      const ss = getPengujiSS_();
      let sh = ss.getSheetByName('PESAN');
      if (!sh) {
        sh = ss.insertSheet('PESAN');
        sh.appendRow(['ID', 'WAKTU', 'PENGIRIM', 'PENERIMA', 'PESAN', 'DIBACA']);
        return jsonOut_({ ok: true, success: true, messages: [] });
      }
      const rows = sh.getDataRange().getValues();
      const me = String(body.user || '').trim().toUpperCase();
      const messages = [];
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const id = String(row[0] || '').trim();
        if (!id) continue;
        const from = String(row[2] || '').trim();
        const to = String(row[3] || '').trim();
        if (!me || to.toUpperCase() === 'SEMUA' || to.toUpperCase() === me || from.toUpperCase() === me) {
          messages.push({
            id: id,
            time: row[1] ? new Date(row[1]).toISOString() : '',
            from: from,
            to: to,
            text: String(row[4] || '')
          });
        }
      }
      return jsonOut_({ ok: true, success: true, messages: messages.slice(-100) });
    }

    // Aksi 6: Kirim Pesan Internal / Broadcast
    if (body.action === 'sendMessage') {
      const from = String(body.from || '').trim();
      const to = String(body.to || 'SEMUA').trim();
      const text = String(body.text || '').trim();
      if (!from || !text) {
        return jsonOut_({ ok: false, success: false, error: 'Pengirim dan isi pesan wajib diisi.' });
      }
      const ss = getPengujiSS_();
      let sh = ss.getSheetByName('PESAN');
      if (!sh) {
        sh = ss.insertSheet('PESAN');
        sh.appendRow(['ID', 'WAKTU', 'PENGIRIM', 'PENERIMA', 'PESAN', 'DIBACA']);
      }
      const now = new Date();
      const id = 'MSG-' + now.getTime() + '-' + Math.floor(Math.random() * 900 + 100);
      sh.appendRow([id, now, from, to, text, '']);
      return jsonOut_({
        ok: true,
        success: true,
        message: { id: id, time: now.toISOString(), from: from, to: to, text: text }
      });
    }

    // Aksi 7: Hapus Pesan Internal (hanya pengirim atau ADMIN)
    if (body.action === 'deleteMessage') {
      const msgId = String(body.id || '').trim();
      const reqUser = String(body.requester || '').trim().toLowerCase();
      if (!msgId) return jsonOut_({ ok: false, success: false, error: 'ID pesan wajib diisi.' });
      const ss = getPengujiSS_();
      const sh = ss.getSheetByName('PESAN');
      if (!sh || sh.getLastRow() < 2) {
        return jsonOut_({ ok: false, success: false, error: 'Pesan tidak ditemukan.' });
      }
      const users = readUserManager_();
      const isAdmin = users.some(u => u.user.toLowerCase() === reqUser && String(u.level).toUpperCase() === 'ADMIN');
      const rows = sh.getDataRange().getValues();
      for (let r = 1; r < rows.length; r++) {
        if (String(rows[r][0] || '').trim() === msgId) {
          const sender = String(rows[r][2] || '').trim().toLowerCase();
          if (!isAdmin && sender !== reqUser) {
            return jsonOut_({ ok: false, success: false, error: 'Hanya pengirim atau ADMIN yang dapat menghapus pesan ini.' });
          }
          sh.deleteRow(r + 1);
          return jsonOut_({ ok: true, success: true, deletedId: msgId });
        }
      }
      return jsonOut_({ ok: false, success: false, error: 'ID pesan tidak ditemukan.' });
    }

    return jsonOut_({ ok: false, success: false, error: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonOut_({ ok: false, success: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
