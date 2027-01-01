/* E-EBTAQ Penguji - Logika Utama Aplikasi */
'use strict';

  const state = {
    apiUrl: typeof DEFAULT_API_URL === 'string' ? DEFAULT_API_URL : '',
    session: null,
    users: DEFAULT_USERS,
    participants: SAMPLE_PARTICIPANTS,
    lembagaList: [],
    editingTpqId: null,
    editingParticipantId: null,
    adminUsers: [],
    editingUsername: null,
    messages: [],
    loginQrScanner: null,
    loginQrRunning: false,
    // grades[subject][participantId] = { scores: {}, total: 8.5, status: 'FREE', updatedAt: '...' }
    grades: {},
    pendingQueue: [],
    currentView: 'home',
    activeWave: 'Gelombang 1',
    activeStudentId: null,
    activeSubject: 'Fashohah',
    draftScores: {},
    directTotal: '',
    qrScanner: null,
    qrRunning: false
  };

  function safeLoad() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      state.apiUrl = DEFAULT_API_URL;
      if (typeof saved.activeWave === 'string') state.activeWave = saved.activeWave;
      if (saved.session) state.session = saved.session;
      if (saved.grades && typeof saved.grades === 'object') state.grades = saved.grades;
      if (Array.isArray(saved.pendingQueue)) state.pendingQueue = saved.pendingQueue;
      if (Array.isArray(saved.lembagaList)) state.lembagaList = saved.lembagaList;
    } catch (e) {}
  }

  function seedDemoGradesIfEmpty() { /* Data hardcode demo dihapus — murni dari sync spreadsheet */ }

  function safeSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        apiUrl: state.apiUrl,
        activeWave: state.activeWave,
        session: state.session,
        grades: state.grades,
        pendingQueue: state.pendingQueue,
        lembagaList: state.lembagaList
      }));
    } catch (e) {}
  }

  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function currentSubjectForRole() {
    if (!state.session) return 'Fashohah';
    return state.session.level === 'ADMIN' ? state.activeSubject : state.session.level;
  }

  function getGrade(subject, studentId) {
    return (state.grades[subject] && state.grades[subject][studentId]) || null;
  }

  function setGradeLocal(subject, studentId, record) {
    if (!state.grades[subject]) state.grades[subject] = {};
    state.grades[subject][studentId] = record;
    safeSave();
  }

  // Kode status aktif per mata uji (kompatibel 100% dengan AppSheet)
  const ACTIVE_STATUS_CODES = {
    Fashohah: 'FSH',
    Gharib: 'GRB',
    Sholat: 'SLT',
    Tajwid: 'TJW',
    Tartil: 'TRTL',
    Wudhu: 'WDL',
    DDH: 'DDH',
    SSP: 'SSP'
  };

  function getActiveStatusCode(subject) {
    return ACTIVE_STATUS_CODES[subject] || 'PROSES';
  }

  function isInProgressStatus(status) {
    const up = String(status || '').trim().toUpperCase();
    if (!up || up === 'FREE' || up === 'ULANG') return false;
    return up === 'PROSES' || Object.values(ACTIVE_STATUS_CODES).includes(up);
  }

  // Cek apakah peserta sedang diuji di mata uji LAIN (tanpa membocorkan nilainya)
  function findOtherActiveSubject(studentId, mySubject) {
    for (const s of SUBJECT_NAMES) {
      if (s === mySubject) continue;
      const g = getGrade(s, studentId);
      if (g && isInProgressStatus(g.status)) return s;
    }
    return null;
  }

  // Filter peserta berdasarkan Gelombang Aktif hari ini (Admin bisa lihat semua)
  function getParticipantsForCurrentUser() {
    if (!state.session) return state.participants;
    if (state.session.level === 'ADMIN') return state.participants;
    if (!state.activeWave) return state.participants;
    return state.participants.filter(p => p.gelombang === state.activeWave);
  }

  function buildPhotoHtml(fotoUrl, nama) {
    if (fotoUrl && fotoUrl.length > 8) {
      let src = fotoUrl;
      const mOpen = fotoUrl.match(/id=([a-zA-Z0-9_-]+)/);
      const mD = fotoUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      const fid = (mOpen && mOpen[1]) || (mD && mD[1]) || '';
      if (fid) src = 'https://drive.google.com/thumbnail?id=' + fid + '&sz=w300';
      return `<img src="${esc(src)}" alt="Foto ${esc(nama)}">`;
    }
    const initials = String(nama || 'P').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; color:var(--gold); text-align:center; padding:8px;">
      <div style="font-size:28px; font-weight:800; line-height:1;">${esc(initials)}</div>
      <div style="font-size:10px; color:var(--muted); margin-top:6px;">Foto 3×4</div>
    </div>`;
  }

  // ==================== VIEW NAVIGATION ====================
  function showView(viewName, fromHistory) {
    if (state.currentView === 'scan' && viewName !== 'scan') {
      stopQrScanner();
    }
    state.currentView = viewName;
    if (!fromHistory && window.history && window.history.pushState) {
      const curSt = window.history.state;
      if (!curSt || curSt.view !== viewName) {
        window.history.pushState({ view: viewName }, '', '#' + viewName);
      }
    }

    ['home', 'scan', 'tes', 'grade', 'hasil', 'rekap', 'admin-sedang-ujian', 'admin-peringkat', 'admin-suntik', 'admin-lembaga', 'admin-peserta', 'admin-akun', 'admin-pengaturan', 'pesan'].forEach(v => {
      $('view-' + v).classList.toggle('hidden', v !== viewName);
    });
    if ((viewName === 'rekap' || viewName.startsWith('admin-')) && state.session && state.session.level !== 'ADMIN') {
      toast('Menu Monitoring hanya untuk Admin');
      viewName = 'home';
      $('view-rekap').classList.add('hidden');
      $('view-home').classList.remove('hidden');
    }
    const shell = document.querySelector('.app-shell');
    if (shell) shell.classList.toggle('wide-mode', viewName === 'rekap' || viewName === 'grade' || viewName === 'admin-peringkat');

    document.querySelectorAll('.bottom-nav .nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    });
    document.querySelectorAll('.drawer-item[data-nav]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    });

    const roleLabel = state.session ? state.session.level.toUpperCase() : '';
    const titleMap = {
      home: 'EBTAQ ' + roleLabel,
      scan: 'Scan QR • ' + roleLabel,
      tes: 'Antrean Uji',
      grade: 'Input Nilai',
      hasil: 'Hasil Ujian',
      rekap: 'Hasil Ujian / Monitoring',
      'admin-sedang-ujian': 'Sedang Ujian',
      'admin-peringkat': 'Peringkat & Ulasan',
      'admin-suntik': 'Suntik Nilai Massal',
      'admin-lembaga': 'Data Lembaga',
      'admin-peserta': 'Data Peserta',
      'admin-akun': 'Akun & QR Login',
      'admin-pengaturan': 'Pengaturan Admin',
      pesan: 'Pesan Internal'
    };
    $('topbar-title').textContent = titleMap[viewName] || 'EBTAQ';

    closeDrawer();

    if (viewName === 'home') renderHome();
    if (viewName === 'scan') renderScanView();
    if (viewName === 'tes') renderTesList();
    if (viewName === 'hasil') renderHasilList();
    if (viewName === 'rekap') { renderRekap(); if (typeof startMonitorPolling === 'function') startMonitorPolling(); }
    else if (typeof stopMonitorPolling === 'function') { stopMonitorPolling(); }
    if (viewName === 'admin-sedang-ujian' && typeof renderAdminSedangUjian === 'function') renderAdminSedangUjian();
    if (viewName === 'admin-peringkat' && typeof renderAdminPeringkat === 'function') renderAdminPeringkat();
    if (viewName === 'admin-suntik' && typeof renderAdminSuntik === 'function') renderAdminSuntik();
    if (viewName === 'admin-lembaga') renderAdminLembaga();
    if (viewName === 'admin-peserta') renderAdminPeserta();
    if (viewName === 'admin-akun') renderAdminAkun();
    if (viewName === 'admin-pengaturan') renderAdminPengaturan();
    if (viewName === 'pesan') renderPesanView();
  }

  function openDrawer() {
    $('side-drawer').classList.add('open');
    $('drawer-backdrop').classList.add('open');
  }
  function closeDrawer() {
    $('side-drawer').classList.remove('open');
    $('drawer-backdrop').classList.remove('open');
  }

  // ==================== LOGIN / LOGOUT ====================
  function renderQuickRoleChips() { /* Auto-input akun dihapus */ }

  function enterApp() {
    $('view-login').classList.add('hidden');
    $('app-chrome').classList.remove('hidden');
    $('drawer-user-title').textContent = 'EBTAQ ' + state.session.level.toUpperCase();
    $('drawer-user-role').textContent = 'Login: ' + state.session.user + ' (' + state.session.nama + ')';
    state.activeSubject = state.session.level === 'ADMIN' ? 'Fashohah' : state.session.level;
    const isAdmin = state.session.level === 'ADMIN';
    const chrome = $('app-chrome');
    if (chrome) {
      chrome.classList.toggle('is-admin', isAdmin);
      chrome.classList.toggle('is-penguji', !isAdmin);
    }
    const pengujiNav = $('nav-penguji-group');
    const adminNav = $('nav-admin-group');
    const pengujiHome = $('home-penguji-grid');
    const adminHome = $('home-admin-grid');
    const bottomNav = document.querySelector('.bottom-nav');
    if (pengujiNav) pengujiNav.classList.toggle('hidden', isAdmin);
    if (adminNav) adminNav.classList.toggle('hidden', !isAdmin);
    if (pengujiHome) pengujiHome.classList.toggle('hidden', isAdmin);
    if (adminHome) adminHome.classList.toggle('hidden', !isAdmin);
    if (bottomNav) bottomNav.classList.toggle('hidden', isAdmin);
    populateGelombangFilter();
    showView('home', true);
    if (window.history && window.history.replaceState) {
      window.history.replaceState({ view: 'home' }, '', '#home');
    }
    if (typeof startMessagePolling === 'function') startMessagePolling();
  }

  async function performServerLogin(payload) {
    const errEl = $('login-error');
    const btnM = $('btn-login-manual');
    if (errEl) errEl.classList.add('hidden');
    if (btnM) btnM.disabled = true;
    toast('Memverifikasi akses...');
    try {
      const res = await fetch(DEFAULT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: 'login' }, payload))
      });
      const data = await res.json();
      if (data && (data.ok || data.success) && data.session) {
        stopLoginQrScanner();
        state.session = data.session;
        safeSave();
        await syncFromApi(true);
        enterApp();
        toast('Selamat datang, ' + state.session.user);
      } else {
        const msg = (data && data.error) || 'Akses ditolak: token/sandi tidak cocok.';
        if (errEl) {
          errEl.textContent = msg;
          errEl.classList.remove('hidden');
        }
        toast(msg);
      }
    } catch (e) {
      const msg = 'Gagal terhubung ke server Apps Script.';
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
      toast(msg);
    } finally {
      if (btnM) btnM.disabled = false;
    }
  }

  function doLogin(userInput, passInput) {
    performServerLogin({ user: userInput.trim(), pass: passInput });
  }

  function startLoginQrScanner() {
    if (typeof Html5Qrcode === 'undefined') {
      toast('Library kamera QR belum termuat.');
      return;
    }
    const wrap = $('login-qr-wrap');
    if (wrap) wrap.classList.remove('hidden');
    if (state.loginQrRunning) return;
    try {
      state.loginQrScanner = new Html5Qrcode('login-qr-reader');
      state.loginQrScanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        decodedText => {
          stopLoginQrScanner();
          const token = String(decodedText || '').trim();
          if (token) performServerLogin({ token: token });
        },
        () => {}
      ).then(() => {
        state.loginQrRunning = true;
      }).catch(() => {
        if (wrap) wrap.classList.add('hidden');
        toast('Izin kamera ditolak. Gunakan login manual.');
      });
    } catch (e) {
      if (wrap) wrap.classList.add('hidden');
      toast('Kamera tidak tersedia. Gunakan login manual.');
    }
  }

  function stopLoginQrScanner() {
    const wrap = $('login-qr-wrap');
    if (wrap) wrap.classList.add('hidden');
    if (state.loginQrScanner && state.loginQrRunning) {
      state.loginQrScanner.stop().then(() => {
        try { state.loginQrScanner.clear(); } catch (e) {}
      }).catch(() => {});
    }
    state.loginQrRunning = false;
  }

  function doLogout() {
    stopQrScanner();
    if (typeof stopMessagePolling === 'function') stopMessagePolling();
    if (typeof stopMonitorPolling === 'function') stopMonitorPolling();
    state.session = null;
    safeSave();
    $('modal-logout').classList.add('hidden');
    $('app-chrome').classList.add('hidden');
    $('view-login').classList.remove('hidden');
    $('login-pass').value = '';
    toast('Anda telah keluar');
  }

  // ==================== HOME ====================
  function renderHome() {
    const subj = currentSubjectForRole();
    const isAdmin = state.session.level === 'ADMIN';
    const chrome = $('app-chrome');
    if (chrome) {
      chrome.classList.toggle('is-admin', isAdmin);
      chrome.classList.toggle('is-penguji', !isAdmin);
    }
    if (isAdmin && typeof updateSedangUjianBadge === 'function') updateSedangUjianBadge();
    const waveLabel = state.activeWave ? state.activeWave : 'Semua Gelombang';
    $('home-subtitle').textContent = isAdmin
      ? 'Mode Administrator • Jadwal aktif: ' + waveLabel
      : 'Penguji: ' + subj + ' • Jadwal aktif: ' + waveLabel;

    const badge = $('home-mode-badge');
    badge.textContent = state.apiUrl ? 'Terhubung API' : 'Terkunci ke API';
    badge.className = 'badge ' + (state.apiUrl ? 'badge-green' : 'badge-gold');

    const visibleParticipants = getParticipantsForCurrentUser();
    const visibleIds = new Set(visibleParticipants.map(p => p.id));
    const totalParticipants = visibleParticipants.length;
    let gradedCount = 0;
    let sum = 0;
    let passCount = 0;
    let failCount = 0;
    let maxScore = -1;
    let avgDenominator = 0;
    const PASS_MIN = 6.0;

    if (isAdmin) {
      visibleParticipants.forEach(p => {
        let allDone = true;
        let anyFail = false;
        SUBJECT_NAMES.forEach(s => {
          const g = getGrade(s, p.id);
          if (g) {
            const sc = Number(g.total) || 0;
            sum += sc;
            avgDenominator++;
            if (g.status === 'FREE') {
              if (sc > maxScore) maxScore = sc;
              if (sc < PASS_MIN) anyFail = true;
            } else {
              allDone = false;
            }
          } else {
            allDone = false;
          }
        });
        if (allDone) {
          gradedCount++;
          if (anyFail) failCount++;
          else passCount++;
        }
      });
      $('home-avg-sub').textContent = 'Ringkasan gabungan semua mata uji (KKM ≥ 6.0)';
    } else {
      const vals = Object.values(state.grades[subj] || {}).filter(v => visibleIds.has(v.id));
      gradedCount = vals.length;
      vals.forEach(v => {
        const sc = Number(v.total) || 0;
        if (v.status === 'FREE') {
          sum += sc;
          avgDenominator++;
          if (sc > maxScore) maxScore = sc;
          if (sc >= PASS_MIN) passCount++;
          else failCount++;
        }
      });
      $('home-avg-sub').textContent = 'Mata uji ' + subj + ' • ' + waveLabel + ' (KKM ≥ 6.0 • maks. 9.0)';
    }

    const ungradedCount = Math.max(0, totalParticipants - gradedCount);
    const tkCount = Math.max(0, totalParticipants - passCount - failCount);
    const pct = totalParticipants > 0 ? Math.min(100, Math.round((gradedCount / totalParticipants) * 100)) : 0;

    $('stat-graded').textContent = gradedCount;
    $('stat-total').textContent = totalParticipants;
    if ($('stat-ungraded')) $('stat-ungraded').textContent = ungradedCount;
    if ($('stat-progress-bar')) $('stat-progress-bar').style.width = pct + '%';
    if ($('stat-pass')) $('stat-pass').textContent = passCount;
    if ($('stat-fail')) $('stat-fail').textContent = failCount;
    if ($('stat-tk')) $('stat-tk').textContent = tkCount;
    if ($('stat-max')) $('stat-max').textContent = maxScore >= 0 ? maxScore.toFixed(2) : '-';
    $('stat-avg').textContent = avgDenominator > 0 ? (sum / avgDenominator).toFixed(2) : '-';

    const qCard = $('offline-queue-card');
    if (state.pendingQueue.length > 0) {
      qCard.classList.remove('hidden');
      $('offline-queue-text').textContent = state.pendingQueue.length + ' nilai menunggu dikirim ke spreadsheet';
    } else {
      qCard.classList.add('hidden');
    }
  }


  // ==================== TES (LIST PESERTA) ====================
  function populateGelombangFilter() {
    const sel = $('tes-filter-shift');
    if (!sel) return;
    const pool = getParticipantsForCurrentUser();
    const shifts = Array.from(new Set(pool.map(p => p.shift).filter(Boolean))).sort();
    sel.innerHTML = '<option value="">Semua Shift</option>' +
      shifts.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  }

  function renderTesList() {
    const q = $('tes-search').value.trim().toLowerCase();
    const shiftFilter = $('tes-filter-shift') ? $('tes-filter-shift').value : '';
    const st = $('tes-filter-status').value;
    const subj = currentSubjectForRole();
    const isAdmin = state.session.level === 'ADMIN';
    const chrome = $('app-chrome');
    if (chrome) {
      chrome.classList.toggle('is-admin', isAdmin);
      chrome.classList.toggle('is-penguji', !isAdmin);
    }
    const sourceList = getParticipantsForCurrentUser();

    const filtered = sourceList.filter(p => {
      const matchQ = !q || String(p.noUrut || '').toLowerCase().includes(q) || String(p.nama || '').toLowerCase().includes(q) || String(p.id || '').toLowerCase().includes(q) || String(p.lembaga || '').toLowerCase().includes(q);
      const matchGel = !shiftFilter || p.shift === shiftFilter;
      const g = getGrade(subj, p.id);
      const done = g && g.status === 'FREE';
      const ongoing = g && g.status !== 'FREE';
      if (done) return false;
      const matchSt = st === 'all'
        || (st === 'ongoing' && ongoing)
        || (st === 'ungraded' && !g);
      return matchQ && matchGel && matchSt;
    });

    $('tes-count-badge').textContent = filtered.length + ' peserta';
    const wrap = $('tes-list');

    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="empty-state">Tidak ada peserta pada jadwal gelombang ini.</div>';
      return;
    }

    wrap.innerHTML = filtered.map(p => {
      const g = getGrade(subj, p.id);
      const busyAt = findOtherActiveSubject(p.id, subj);
      const lockedOther = !isAdmin && !!busyAt;

      let pillHtml = `<div class="score-pill">–</div>`;
      if (lockedOther) {
        pillHtml = `<div class="score-pill" style="background:rgba(250,204,21,0.14); color:#facc15; border-color:rgba(250,204,21,0.4); font-size:11px;">⏳ Di ${esc(busyAt)}</div>`;
      } else if (g && isInProgressStatus(g.status)) {
        pillHtml = `<div class="score-pill graded" style="font-size:13px;">⏳ ${Number(g.total).toFixed(2)}</div>`;
      } else if (g && g.status === 'FREE') {
        pillHtml = `<div class="score-pill graded" style="color:#4ade80; border-color:rgba(34,197,94,0.45); background:rgba(34,197,94,0.12); font-size:13px;">✓ ${Number(g.total).toFixed(2)}</div>`;
      } else if (g) {
        pillHtml = `<div class="score-pill graded" style="color:#f87171; border-color:rgba(239,68,68,0.45); background:rgba(239,68,68,0.12); font-size:13px;">↻ ${Number(g.total).toFixed(2)}</div>`;
      }

      return `
        <div class="participant-card ${lockedOther ? 'locked-other' : ''}" data-id="${esc(p.id)}" data-busy="${esc(busyAt || '')}">
          <div class="p-meta">
            <div class="p-name">${p.noUrut ? `<span style="color:var(--gold); font-variant-numeric:tabular-nums; margin-right:6px;">#${esc(p.noUrut)}</span>` : ''}${esc(p.nama)}</div>
            <div class="p-sub">${esc(p.id)} • ${esc(p.shift)}${cleanBeritaAcara(p.beritaAcara) ? ' • <b style="color:#fb923c;">⚠ ' + esc(cleanBeritaAcara(p.beritaAcara)) + '</b>' : ''}${isAdmin ? '<br>' + esc(p.lembaga) : ''}</div>
          </div>
          ${pillHtml}
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('.participant-card').forEach(card => {
      card.addEventListener('click', () => {
        if (!isAdmin && card.dataset.busy) {
          toast('⏳ Peserta sedang ujian di ' + card.dataset.busy + '. Tidak bisa diuji bersamaan.');
          return;
        }
        openGrading(card.dataset.id);
      });
    });
  }

  // ==================== GRADING FORM ====================
  function openGrading(studentId, fromScan = false) {
    const student = state.participants.find(p => p.id === studentId);
    if (!student) return;
    const prev = state.currentView;
    if (prev === 'tes' || prev === 'hasil' || prev === 'rekap' || prev === 'admin-sedang-ujian') {
      state.gradeReturnView = prev;
    } else if (state.session && state.session.level === 'ADMIN') {
      state.gradeReturnView = 'rekap';
    } else {
      state.gradeReturnView = fromScan ? 'hasil' : 'tes';
    }
    state.activeStudentId = studentId;
    const isAdminNow = state.session && state.session.level === 'ADMIN';
    const mySubjNow = currentSubjectForRole();
    const existingNow = getGrade(mySubjNow, studentId);
    const busyOtherNow = !isAdminNow ? findOtherActiveSubject(studentId, mySubjNow) : null;
    if (fromScan && !isAdminNow && !existingNow && !busyOtherNow) {
      // Auto-sinyal ke Admin & penguji lain bahwa siswa sedang ujian di ruang ini
      setTimeout(() => {
        if (state.currentView === 'grade' && state.activeStudentId === studentId) {
          saveCurrentGrade(getActiveStatusCode(mySubjNow), true);
        }
      }, 200);
    }

    const isAdmin = state.session.level === 'ADMIN';
    const chrome = $('app-chrome');
    if (chrome) {
      chrome.classList.toggle('is-admin', isAdmin);
      chrome.classList.toggle('is-penguji', !isAdmin);
    }
    $('grade-admin-picker').classList.toggle('hidden', !isAdmin);

    if (isAdmin) {
      const sel = $('grade-subject-select');
      sel.innerHTML = SUBJECT_NAMES.map(s => `<option value="${s}" ${s === state.activeSubject ? 'selected' : ''}>${s}</option>`).join('');
    }

    renderGradingForm();
    showView('grade');
  }

  function renderGradingForm() {
    const student = state.participants.find(p => p.id === state.activeStudentId);
    if (!student) return;
    const subj = currentSubjectForRole();
    const existing = getGrade(subj, student.id);
    const items = RUBRICS[subj] || [];

    $('grade-subject-badge').textContent = subj;
    $('grade-student-card').innerHTML = `
      <div class="student-photo-frame">${buildPhotoHtml(student.foto, student.nama)}</div>
      <div style="text-align:center;">
        <div style="font-size:16px; font-weight:800; line-height:1.25;">${esc(student.nama)}</div>
        <div style="font-size:12px; color:var(--gold); font-weight:700; margin-top:4px;">${esc(student.id)}</div>
        <div style="font-size:12px; color:var(--muted); margin-top:4px;">${esc(student.lp)} • ${esc(student.gelombang)} (${esc(student.shift)})</div>
        ${state.session && state.session.level === 'ADMIN' ? '<div style="font-size:12px; color:var(--muted); margin-top:2px;">' + esc(student.lembaga) + '</div>' : ''}
      </div>
      ${cleanBeritaAcara(student.beritaAcara) ? `<div class="ba-alert" style="margin-top:12px; text-align:center; font-weight:800; font-size:13px; padding:9px 12px; border-radius:10px; ${isRemedialBeritaAcara(student.beritaAcara) ? 'background:rgba(239,68,68,0.2); border:1px solid rgba(248,113,113,0.75); color:#fecaca;' : 'background:rgba(249,115,22,0.2); border:1px solid rgba(251,146,60,0.7); color:#ffedd5;'}">⚠ ${esc(cleanBeritaAcara(student.beritaAcara))}</div>` : ''}
    `;

    // Default setiap indikator adalah NILAI SEMPURNA (item.max)
    state.draftScores = {};
    items.forEach(item => {
      if (existing && existing.scores && existing.scores[item.key] !== undefined) {
        state.draftScores[item.key] = Number(existing.scores[item.key]);
      } else {
        state.draftScores[item.key] = item.max;
      }
    });

    state.directTotal = existing && existing.isDirect ? String(existing.total) : '';
    $('grade-direct-total').value = state.directTotal;
    const stSel = $('grade-status-select');
    if (stSel) stSel.value = existing ? existing.status : getActiveStatusCode(subj);
    const btnResetG = $('btn-admin-reset-grade');
    if (btnResetG) {
      btnResetG.classList.toggle('hidden', !(state.session && state.session.level === 'ADMIN' && existing));
      btnResetG.onclick = resetCurrentGrade;
    }

    const container = $('grade-rubric-container');
    container.innerHTML = items.map(item => {
      const curVal = Number(state.draftScores[item.key]);
      const isDeducted = curVal < item.max;
      return `
        <div class="stepper-row ${isDeducted ? 'deducted' : ''}" data-row-key="${esc(item.key)}">
          <div style="min-width:0; flex:1;">
            <div class="rubric-title ${item.rtl ? 'rtl' : ''}" style="${item.rtl ? 'text-align:right;' : ''}">${esc(item.label)}</div>
            <div class="step-max">Maks. ${item.max} • Langkah −${item.step}</div>
          </div>
          <div class="stepper-controls">
            <button type="button" class="step-btn minus" data-dir="-1" data-key="${esc(item.key)}" data-step="${item.step}" data-max="${item.max}" ${curVal <= 0 ? 'disabled' : ''}>−</button>
            <span class="step-val" data-val-for="${esc(item.key)}">${curVal.toFixed(2).replace(/\.00$/, '')}</span>
            <button type="button" class="step-btn plus" data-dir="1" data-key="${esc(item.key)}" data-step="${item.step}" data-max="${item.max}" ${curVal >= item.max ? 'disabled' : ''}>+</button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.step-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.key;
        const dir = Number(btn.dataset.dir);
        const step = Number(btn.dataset.step);
        const max = Number(btn.dataset.max);
        const cur = Number(state.draftScores[k]);
        const next = Math.min(max, Math.max(0, Number((cur + dir * step).toFixed(2))));

        state.draftScores[k] = next;
        state.directTotal = '';
        $('grade-direct-total').value = '';

        const row = container.querySelector('[data-row-key="' + CSS.escape(k) + '"]');
        if (row) {
          row.classList.toggle('deducted', next < max);
          const lbl = row.querySelector('[data-val-for="' + CSS.escape(k) + '"]');
          if (lbl) lbl.textContent = next.toFixed(2).replace(/\.00$/, '');
          const minusBtn = row.querySelector('.minus');
          const plusBtn = row.querySelector('.plus');
          if (minusBtn) minusBtn.disabled = next <= 0;
          if (plusBtn) plusBtn.disabled = next >= max;
        }
        updateTotalDisplay();
      });
    });

    updateTotalDisplay();
  }

  function calcDraftTotal() {
    if (state.directTotal !== '') {
      const n = parseFloat(state.directTotal);
      return Number.isFinite(n) ? Math.min(9, Math.max(0, n)) : 0;
    }
    const sum = Object.values(state.draftScores).reduce((s, v) => s + (Number(v) || 0), 0);
    return Math.min(9, Number(sum.toFixed(2)));
  }

  function cleanBeritaAcara(text) {
    const s = String(text || '').trim();
    if (!s) return '';
    if (/^(-+|–|—|normal|sehat|nihil|kosong|tidak ada|tdk ada|no|none|n\/a|0|\.+)$/i.test(s)) return '';
    return s;
  }

  function isRemedialBeritaAcara(text) {
    return /remidial|remedial|mengulang|wajib\s*lulus/i.test(cleanBeritaAcara(text));
  }

  function updateTotalDisplay() {
    const total = calcDraftTotal();
    $('grade-total-display').textContent = total.toFixed(2);
    const warnEl = $('grade-ba-bottom-warning');
    if (!warnEl) return;
    const student = state.participants.find(p => p.id === state.activeStudentId);
    const ba = student ? cleanBeritaAcara(student.beritaAcara) : '';
    if (!ba) {
      warnEl.classList.add('hidden');
      warnEl.textContent = '';
      return;
    }
    const isRem = isRemedialBeritaAcara(ba);
    const belowKkm = total < 6.0;
    warnEl.classList.remove('hidden');
    if (isRem && belowKkm) {
      warnEl.style.background = 'rgba(239,68,68,0.18)';
      warnEl.style.border = '1px solid rgba(248,113,113,0.75)';
      warnEl.style.borderLeft = '4px solid #ef4444';
      warnEl.style.color = '#fecaca';
      warnEl.style.textAlign = 'center';
      warnEl.textContent = '⚠ ' + ba + ' (Nilai < 6.00)';
    } else if (isRem) {
      warnEl.style.background = 'rgba(249,115,22,0.18)';
      warnEl.style.border = '1px solid rgba(251,146,60,0.65)';
      warnEl.style.borderLeft = '4px solid #f97316';
      warnEl.style.color = '#ffedd5';
      warnEl.textContent = '⚠ ' + ba;
    } else {
      warnEl.style.background = 'rgba(249,115,22,0.14)';
      warnEl.style.border = '1px solid rgba(251,146,60,0.5)';
      warnEl.style.borderLeft = '4px solid #f97316';
      warnEl.style.color = '#ffedd5';
      warnEl.textContent = '⚠ ' + ba;
    }
  }

  async function saveCurrentGrade(overrideStatus, silent) {
    const student = state.participants.find(p => p.id === state.activeStudentId);
    if (!student) return;
    const subj = currentSubjectForRole();
    const total = Number(calcDraftTotal().toFixed(2));
    const stSel = $('grade-status-select');
    const rawStatus = overrideStatus || (stSel ? stSel.value : 'FREE');
    const status = rawStatus === 'FREE' ? 'FREE' : (rawStatus === 'ULANG' ? 'ULANG' : getActiveStatusCode(subj));
    const isDirect = state.directTotal !== '';

    const payload = {
      action: 'saveGrade',
      subject: subj,
      id: student.id,
      nama: student.nama,
      scores: isDirect ? {} : Object.assign({}, state.draftScores),
      total: total,
      status: status,
      isDirect: isDirect,
      penilai: state.session.user,
      updatedAt: new Date().toISOString()
    };

    setGradeLocal(subj, student.id, payload);

    if (state.apiUrl) {
      try {
        const res = await fetch(state.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data && (data.success || data.ok)) {
          if (!silent) toast('Nilai ' + subj + ' tersimpan ke Spreadsheet!');
        } else {
          enqueueOffline(payload);
          if (!silent) toast('Disimpan lokal (antre sinkronisasi)');
        }
      } catch (e) {
        enqueueOffline(payload);
        if (!silent) toast('Offline: nilai masuk antrean sinkronisasi');
      }
    } else if (!silent) {
      toast('Nilai ' + subj + ' tersimpan (' + total.toFixed(2) + ')');
    }

    if (!silent) {
      showView(state.gradeReturnView || (state.session && state.session.level === 'ADMIN' ? 'rekap' : 'hasil'));
    }
  }

  async function resetCurrentGrade() {
    if (!state.session || state.session.level !== 'ADMIN') return;
    const student = state.participants.find(p => p.id === state.activeStudentId);
    if (!student) return;
    const subj = currentSubjectForRole();
    if (!confirm('Reset status & nilai ' + student.nama + ' pada mata uji ' + subj + ' agar kembali netral (belum ujian)?')) return;

    const btn = $('btn-admin-reset-grade');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'resetGrade',
          subject: subj,
          id: student.id,
          requester: state.session.user
        })
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        if (data.deleted === false) {
          toast('Perhatian: baris ID ' + student.id + ' tidak ditemukan di sheet ' + subj + '.');
          return;
        }
        if (state.grades[subj]) delete state.grades[subj][student.id];
        safeSave();
        const cnt = data.deletedCount || 1;
        toast('Status ' + student.nama + ' di ' + subj + ' direset (' + cnt + ' baris dihapus).');
        showView('rekap');
      } else {
        toast('Gagal reset: ' + ((data && data.error) || 'Periksa api-penguji.gs'));
      }
    } catch (e) {
      toast('Gagal terhubung ke server untuk reset status.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function enqueueOffline(payload) {
    state.pendingQueue = state.pendingQueue.filter(
      q => !(q.subject === payload.subject && q.id === payload.id)
    );
    state.pendingQueue.push(payload);
    safeSave();
  }

  async function flushQueue() {
    if (!state.apiUrl) {
      toast('Atur URL Apps Script dulu di Pengaturan');
      return;
    }
    if (state.pendingQueue.length === 0) {
      toast('Tidak ada antrean yang perlu dikirim');
      return;
    }

    const remaining = [];
    let sent = 0;
    for (const item of state.pendingQueue) {
      try {
        const res = await fetch(state.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(item)
        });
        const data = await res.json();
        if (data && (data.success || data.ok)) sent++;
        else remaining.push(item);
      } catch (e) {
        remaining.push(item);
      }
    }
    state.pendingQueue = remaining;
    safeSave();
    renderHome();
    toast(sent + ' nilai tersinkron, ' + remaining.length + ' tersisa');
  }

  // ==================== HASIL UJIAN ====================
  function renderHasilList() {
    const isAdmin = state.session.level === 'ADMIN';
    const chrome = $('app-chrome');
    if (chrome) {
      chrome.classList.toggle('is-admin', isAdmin);
      chrome.classList.toggle('is-penguji', !isAdmin);
    }
    const filterWrap = $('hasil-subject-filter-wrap');
    filterWrap.classList.toggle('hidden', !isAdmin);

    if (isAdmin && $('hasil-subject-filter').options.length === 0) {
      $('hasil-subject-filter').innerHTML = SUBJECT_NAMES.map(s => `<option value="${s}">${s}</option>`).join('');
      $('hasil-subject-filter').value = state.activeSubject;
    }

    const subj = isAdmin ? $('hasil-subject-filter').value : state.session.level;
    const q = $('hasil-search').value.trim().toLowerCase();
    const nameMap = {};
    const noUrutMap = {};
    (state.participants || []).forEach(p => {
      nameMap[p.id] = p.nama;
      noUrutMap[p.id] = String(p.noUrut || '').trim();
    });
    const visibleIds = new Set(getParticipantsForCurrentUser().map(p => p.id));

    const entries = Object.values(state.grades[subj] || {})
      .filter(r => (r.status === 'FREE') && (isAdmin || visibleIds.has(r.id)))
      .map(r => Object.assign({}, r, {
        displayNama: r.nama || nameMap[r.id] || r.id,
        displayNoUrut: noUrutMap[r.id] || ''
      }))
      .filter(r => {
        if (!q) return true;
        return r.displayNoUrut.toLowerCase().includes(q) ||
          String(r.displayNama).toLowerCase().includes(q) ||
          String(r.id).toLowerCase().includes(q);
      })
      .reverse();

    const wrap = $('hasil-list');
    if (entries.length === 0) {
      wrap.innerHTML = `<div class="empty-state">Belum ada peserta yang dinilai untuk <b>${esc(subj)}</b>${!isAdmin && state.activeWave ? ' pada <b>' + esc(state.activeWave) + '</b>' : ''}.<br>Gunakan menu <b>Scan QR</b> atau <b>Data Peserta</b> untuk mulai menilai.</div>`;
      return;
    }

    wrap.innerHTML = entries
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .map(r => `
        <div class="participant-card" data-id="${esc(r.id)}" data-subj="${esc(subj)}">
          <div class="p-meta">
            <div class="p-name">${r.displayNoUrut ? `<span style="color:var(--gold); font-variant-numeric:tabular-nums; margin-right:6px;">#${esc(r.displayNoUrut)}</span>` : ''}${esc(r.displayNama)}</div>
            <div class="p-sub">${esc(r.id)} • <span class="badge ${r.status === 'FREE' ? 'badge-green' : (isInProgressStatus(r.status) ? 'badge-gold' : 'badge-red')}">${r.status === 'FREE' ? '✓ Selesai' : (isInProgressStatus(r.status) ? '⏳ Sedang Ujian' : '↻ Ulang')}</span></div>
          </div>
          <div class="score-pill graded">${Number(r.total).toFixed(2)}</div>
        </div>
      `).join('');

    wrap.querySelectorAll('.participant-card').forEach(card => {
      card.addEventListener('click', () => {
        if (state.session.level === 'ADMIN') state.activeSubject = card.dataset.subj;
        openGrading(card.dataset.id);
      });
    });
  }


  // ==================== TEMA GELAP / TERANG ====================
  const THEME_KEY = 'eebtaq_theme_v1';
  function getCurrentTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (e) {}
    return 'dark';
  }
  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    const icon = $('theme-toggle-icon');
    if (icon) icon.textContent = t === 'light' ? '🌙' : '☀️';
    const sel = $('admin-theme-select');
    if (sel && sel.value !== t) sel.value = t;
    const logoSrc = t === 'light' ? 'logo-light.png' : 'logo.png';
    document.querySelectorAll('img[alt="Logo EBTAQ"]').forEach(img => {
      if (img.getAttribute('src') !== logoSrc) img.setAttribute('src', logoSrc);
    });
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t === 'light' ? '#00acc1' : '#facc15');
  }
  function toggleTheme() {
    applyTheme(getCurrentTheme() === 'light' ? 'dark' : 'light');
  }

  // ==================== PENCARIAN MANUAL SCAN QR (NO. ABSEN / NAMA / ID) ====================
  function findScanMatches(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return [];
    const pool = getParticipantsForCurrentUser();
    const isNum = /^\d+$/.test(q);
    return pool.filter(p => {
      const no = String(p.noUrut || '').trim().toLowerCase();
      const id = String(p.id || '').trim().toLowerCase();
      const nama = String(p.nama || '').trim().toLowerCase();
      if (isNum) return no === q || no.startsWith(q) || id.includes(q) || nama.includes(q);
      return nama.includes(q) || id.includes(q) || no === q;
    }).sort((a, b) => {
      if (isNum) {
        const aExact = String(a.noUrut || '').trim() === q ? 0 : 1;
        const bExact = String(b.noUrut || '').trim() === q ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
      }
      return (parseInt(a.noUrut, 10) || 99999) - (parseInt(b.noUrut, 10) || 99999);
    }).slice(0, 12);
  }

  function renderScanManualResults() {
    const inp = $('manual-id-input');
    const wrap = $('manual-search-results');
    if (!inp || !wrap) return;
    const q = inp.value.trim();
    if (!q) {
      wrap.innerHTML = '';
      wrap.classList.add('hidden');
      return;
    }
    const matches = findScanMatches(q);
    wrap.classList.remove('hidden');
    if (!matches.length) {
      wrap.innerHTML = '<div style="font-size:12px; color:var(--muted); padding:8px 4px;">Tidak ada peserta yang cocok di gelombang aktif.</div>';
      return;
    }
    wrap.innerHTML = matches.map(p => {
      const noLabel = p.noUrut ? esc(p.noUrut) : '–';
      return `<button type="button" class="scan-result-item" data-id="${esc(p.id)}">
        <span class="scan-result-no">${noLabel}</span>
        <div class="scan-result-main">
          <div class="scan-result-name">${esc(p.nama)}</div>
          <div class="scan-result-meta">${esc(p.id)}${p.shift ? ' • ' + esc(p.shift) : ''}</div>
        </div>
      </button>`;
    }).join('');
    wrap.querySelectorAll('.scan-result-item').forEach(btn => {
      btn.onclick = () => handleScannedCode(btn.dataset.id);
    });
  }

  // ==================== EXPORT CSV BACKUP & IJAZAH (KHUSUS ADMIN) ====================
  function terbilangIndo(x) {
    const angka = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    const num = Number(x);
    if (isNaN(num)) return '';
    const n = Math.abs(num);
    const intPart = Math.floor(n);
    const decRaw = String(num).split('.')[1] || '';

    function convInt(v) {
      if (v < 12) return angka[v];
      if (v < 20) return convInt(v - 10) + ' Belas';
      if (v < 100) return (convInt(Math.floor(v / 10)) + ' Puluh ' + convInt(v % 10)).trim();
      if (v < 200) return ('Seratus ' + convInt(v - 100)).trim();
      if (v < 1000) return (convInt(Math.floor(v / 100)) + ' Ratus ' + convInt(v % 100)).trim();
      return String(v);
    }

    let hasil = intPart === 0 ? 'Nol' : convInt(intPart);
    const decTrim = decRaw.replace(/0+$/, '');
    if (decTrim.length > 0) {
      hasil += ' Koma';
      for (const ch of decTrim) {
        const digit = parseInt(ch, 10);
        hasil += ' ' + (digit === 0 ? 'Nol' : angka[digit]);
      }
    }
    return hasil.replace(/\s+/g, ' ').trim();
  }

  function getActiveMonitorFilters() {
    const st = (typeof pesertaFilterState !== 'undefined') ? pesertaFilterState : null;
    return {
      q: ($('monitor-search') ? $('monitor-search').value : '').trim().toLowerCase(),
      korcam: st ? Array.from(st.korcam) : [],
      lembaga: st ? Array.from(st.lembaga) : [],
      gel: st ? Array.from(st.gel) : [],
      shift: st ? Array.from(st.shift) : [],
      lp: st ? Array.from(st.lp) : []
    };
  }

  function getFilteredParticipantsForCsv(scope) {
    const all = state.participants || [];
    if (scope !== 'filtered') return all;
    const f = getActiveMonitorFilters();
    return all.filter(p => {
      if (typeof matchesSharedPesertaFilter === 'function') {
        if (!matchesSharedPesertaFilter(p)) return false;
      }
      if (f.q) {
        const hay = [p.id, p.nama, p.lembaga, p.noUrut].join(' ').toLowerCase();
        if (!hay.includes(f.q)) return false;
      }
      return true;
    });
  }

  function slugPart(str) {
    return String(str || '').trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function buildSuggestedCsvFilename(scope) {
    const stamp = new Date().toISOString().slice(0, 10);
    if (scope !== 'filtered') return 'EBTAQ_Semua_Peserta_' + stamp;
    const f = getActiveMonitorFilters();
    const parts = ['EBTAQ'];
    if (f.korcam.length === 1) parts.push(slugPart(f.korcam[0]));
    else if (f.korcam.length > 1) parts.push(f.korcam.length + '_Korcam');
    if (f.gel.length === 1) parts.push(slugPart(f.gel[0]));
    else if (f.gel.length > 1) parts.push(f.gel.length + '_Gelombang');
    if (f.shift.length === 1) parts.push(slugPart(f.shift[0]));
    else if (f.shift.length > 1) parts.push(f.shift.length + '_Shift');
    if (f.lembaga.length === 1) parts.push(slugPart(f.lembaga[0]));
    else if (f.lembaga.length > 1) parts.push(f.lembaga.length + '_Lembaga');
    if (f.lp.length === 1) parts.push(slugPart(f.lp[0]));
    if (f.q) parts.push('Cari_' + slugPart(f.q).slice(0, 18));
    if (parts.length === 1) parts.push('Semua_Peserta');
    parts.push(stamp);
    return parts.join('_');
  }

  function updateExportCsvModalUi() {
    const scopeSel = $('export-csv-scope');
    const nameInp = $('export-csv-filename');
    if (!scopeSel || !nameInp) return;
    const filteredCount = getFilteredParticipantsForCsv('filtered').length;
    const allCount = (state.participants || []).length;
    const optFiltered = scopeSel.querySelector('option[value="filtered"]');
    const optAll = scopeSel.querySelector('option[value="all"]');
    if (optFiltered) optFiltered.textContent = `Sesuai Filter Monitoring Saat Ini (${filteredCount} peserta)`;
    if (optAll) optAll.textContent = `Semua Peserta (${allCount} peserta)`;
    nameInp.value = buildSuggestedCsvFilename(scopeSel.value);
  }

  function exportAdminCsvBackup() {
    if (!state.session || state.session.level !== 'ADMIN') {
      toast('Unduh CSV hanya untuk Admin.');
      return;
    }
    const modal = $('modal-export-csv');
    if (!modal) {
      downloadAdminCsvFile('all', buildSuggestedCsvFilename('all'));
      return;
    }
    const scopeSel = $('export-csv-scope');
    const f = getActiveMonitorFilters();
    const hasFilter = Boolean(f.gel || f.shift || f.lembaga || f.q);
    if (scopeSel) scopeSel.value = hasFilter ? 'filtered' : 'all';
    updateExportCsvModalUi();
    modal.classList.remove('hidden');

    if (scopeSel) scopeSel.onchange = updateExportCsvModalUi;
    $('btn-cancel-export-csv').onclick = () => modal.classList.add('hidden');
    modal.onclick = e => { if (e.target === modal) modal.classList.add('hidden'); };
    $('btn-confirm-export-csv').onclick = () => {
      const scope = scopeSel ? scopeSel.value : 'all';
      const customName = $('export-csv-filename') ? $('export-csv-filename').value.trim() : '';
      modal.classList.add('hidden');
      downloadAdminCsvFile(scope, customName || buildSuggestedCsvFilename(scope));
    };
  }

  function formatIndoComma(num, decimals) {
    if (num === '' || num === null || num === undefined || isNaN(Number(num))) return '';
    return Number(num).toFixed(decimals).replace('.', ',');
  }

  function formatTtlCsv(tempat, tglStr) {
    const t = String(tempat || '').trim();
    const d = String(tglStr || '').trim();
    if (!t && !d) return '';
    if (!d) return t;
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const parts = d.split('/');
    if (parts.length === 3) {
      const mIdx = parseInt(parts[1], 10) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        return (t ? t + ', ' : '') + `${parts[0].padStart(2, '0')} ${months[mIdx]} ${parts[2]}`;
      }
    }
    return t ? `${t}, ${d}` : d;
  }

  function downloadAdminCsvFile(scope, rawFilename) {
    const list = getFilteredParticipantsForCsv(scope);
    if (!list.length) {
      toast('Tidak ada peserta pada cakupan/filter yang dipilih.');
      return;
    }

    // Header kompatibel penuh dengan ijazahdepan.html, lampirannilai.html, & labelpackaging.html
    const headers = [
      'No.', 'ID Peserta', 'Nama Lengkap', 'L/P',
      'TEMPAT LAHIR', 'TANGGAL LAHIR', 'Nama Ayah', 'Nama Ibu',
      'Foto', 'Image', 'Asal Lembaga', 'Gelombang', 'Shift', 'TTL', 'Berita Acara',
      'N. FSH', 'N. TRL', 'N. TJW', 'N. GRB', 'N. SSP', 'N. DDH', 'N. SLT', 'N. WDL',
      'TOTAL', 'RATA-RATA', 'TERBILANG TOTAL', 'TERBILANG RATA-RATA', 'L / TL'
    ];
    const cleanCell = v => '"' + String(v == null ? '' : v).replace(/\r?\n/g, ' ').replace(/"/g, '""') + '"';
    const csvLines = [headers.map(cleanCell).join(';')];

    const scoreMap = [
      'Fashohah', 'Tartil', 'Tajwid', 'Gharib', 'SSP', 'DDH', 'Sholat', 'Wudhu'
    ];

    list.forEach((p, idx) => {
      const scoreVals = [];
      let sum = 0;
      let count = 0;
      scoreMap.forEach(subj => {
        const g = getGrade(subj, p.id);
        if (g && g.total !== '' && g.total !== undefined && !isNaN(Number(g.total))) {
          const val = Number(g.total);
          scoreVals.push(formatIndoComma(val, 2));
          sum += val;
          count++;
        } else {
          scoreVals.push('');
        }
      });

      const avg = count > 0 ? Math.round((sum / count) * 100) / 100 : '';
      const sumRounded = count > 0 ? Math.round(sum * 100) / 100 : '';
      const minScore = scoreVals.filter(v => v !== '').length
        ? Math.min(...scoreVals.filter(v => v !== '').map(v => parseFloat(String(v).replace(',', '.'))))
        : 0;
      const ltl = (count === 0 || sum === 0) ? 'x' : (count === scoreMap.length ? (minScore >= 6.0 ? 'L' : 'TL') : 'TL');

      let imgThumb = p.foto || '';
      const mOpen = imgThumb.match(/id=([a-zA-Z0-9_-]+)/);
      const mD = imgThumb.match(/\/d\/([a-zA-Z0-9_-]+)/);
      const fid = (mOpen && mOpen[1]) || (mD && mD[1]) || '';
      if (fid) imgThumb = 'https://drive.google.com/thumbnail?id=' + fid;

      const row = [
        p.noUrut || (idx + 1),
        p.id || '',
        p.nama || '',
        p.lp || '',
        p.tempatLahir || '',
        p.tanggalLahir || '',
        p.bin || '',
        p.binti || '',
        p.foto || '',
        imgThumb,
        p.lembaga || '',
        p.gelombang || '',
        p.shift || '',
        formatTtlCsv(p.tempatLahir, p.tanggalLahir),
        p.beritaAcara || '',
        ...scoreVals,
        sumRounded !== '' ? formatIndoComma(sumRounded, 2) : '',
        avg !== '' ? formatIndoComma(avg, 2) : '',
        sumRounded !== '' ? terbilangIndo(sumRounded) : '',
        avg !== '' ? terbilangIndo(avg) : '',
        ltl
      ];
      csvLines.push(row.map(cleanCell).join(';'));
    });

    let safeName = String(rawFilename || 'EBTAQ_Backup').replace(/[\\/:*?"<>|]/g, '_').trim();
    if (!safeName.toLowerCase().endsWith('.csv')) safeName += '.csv';

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`CSV "${safeName}" diunduh (${list.length} peserta)`);
  }

  function exportHasilCsv() {
    const subj = state.session.level === 'ADMIN' ? $('hasil-subject-filter').value : state.session.level;
    const rows = Object.values(state.grades[subj] || {});
    if (rows.length === 0) {
      toast('Belum ada data nilai untuk diekspor');
      return;
    }
    const headers = ['ID', 'PESERTA', ...RUBRICS[subj].map(r => r.key), 'Total Nilai', 'STATUS'];
    const csvLines = [headers.map(h => '"' + h.replace(/"/g, '""') + '"').join(',')];
    rows.forEach(r => {
      const line = [
        r.id,
        r.nama,
        ...RUBRICS[subj].map(item => (r.scores && r.scores[item.key] !== undefined ? r.scores[item.key] : '')),
        r.total,
        r.status
      ];
      csvLines.push(line.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(','));
    });

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Hasil_' + subj + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('File CSV ' + subj + ' diunduh');
  }


  // ==================== SYNC FROM APPS SCRIPT (OPTIONAL) ====================
  async function syncFromApi(silent) {
    const statusEl = $('login-sync-status');
    if (statusEl) {
      statusEl.style.color = 'var(--muted)';
      statusEl.textContent = 'Menyinkronkan data dari spreadsheet...';
    }
    if (!silent) toast('Menyinkronkan data...');
    try {
      const sep = DEFAULT_API_URL.includes('?') ? '&' : '?';
      const res = await fetch(DEFAULT_API_URL + sep + 'api=penguji_init');
      const data = await res.json();
      if (data && (data.success || data.ok)) {
        state.participants = Array.isArray(data.participants) ? data.participants : [];
        state.users = Array.isArray(data.users) ? data.users : [];
        if (data.grades && typeof data.grades === 'object') {
          state.grades = data.grades;
        }
        if (Array.isArray(data.lembaga)) {
          state.lembagaList = data.lembaga;
        }
        if (typeof data.activeWave === 'string') {
          state.activeWave = data.activeWave;
        }
        safeSave();
        populateGelombangFilter();
        if (state.session) showView(state.currentView);
        const msg = 'Terhubung ke server (' + state.participants.length + ' peserta termuat)';
        if (statusEl) {
          statusEl.style.color = 'var(--success)';
          statusEl.textContent = '✓ ' + msg;
        }
        if (!silent) toast(msg);
        return true;
      } else {
        const errMsg = 'Sync gagal: respons tidak valid' + (data && data.error ? ' (' + data.error + ')' : '');
        if (statusEl) {
          statusEl.style.color = 'var(--danger)';
          statusEl.textContent = '✕ ' + errMsg;
        }
        if (!silent) toast(errMsg);
        return false;
      }
    } catch (e) {
      const errMsg = 'Gagal terhubung ke API Apps Script.';
      if (statusEl) {
        statusEl.style.color = 'var(--danger)';
        statusEl.textContent = '✕ ' + errMsg;
      }
      if (!silent) toast(errMsg);
      return false;
    }
  }

  // ==================== SETTINGS MODAL ====================
  function openSettings() { /* URL terkunci di js/config.js */ }

  // ==================== INIT EVENTS ====================
  function bindEvents() {
    $('login-form').addEventListener('submit', e => {
      e.preventDefault();
      doLogin($('login-user').value, $('login-pass').value);
    });

    $('btn-open-drawer').addEventListener('click', openDrawer);
    $('drawer-backdrop').addEventListener('click', closeDrawer);
    $('btn-sync-now').addEventListener('click', () => {
      if (state.pendingQueue.length > 0) flushQueue();
      else syncFromApi();
    });

    document.querySelectorAll('[data-nav]').forEach(el => {
      el.addEventListener('click', () => showView(el.dataset.nav));
    });

    const bSyncLogin = $('btn-sync-login'); if (bSyncLogin) bSyncLogin.addEventListener('click', () => syncFromApi(false));
    const bAdminSync = $('btn-admin-sync-now'); if (bAdminSync) bAdminSync.addEventListener('click', () => syncFromApi(false));
    
    

    const bHL = $('btn-home-logout'); if (bHL) bHL.addEventListener('click', () => $('modal-logout').classList.remove('hidden'));
    const bNL = $('btn-nav-logout'); if (bNL) bNL.addEventListener('click', () => $('modal-logout').classList.remove('hidden'));
    $('btn-drawer-logout').addEventListener('click', () => { closeDrawer(); $('modal-logout').classList.remove('hidden'); });
    $('btn-cancel-logout').addEventListener('click', () => $('modal-logout').classList.add('hidden'));
    $('btn-confirm-logout').addEventListener('click', doLogout);

    $('btn-start-scan').addEventListener('click', startQrScanner);
    $('btn-stop-scan').addEventListener('click', stopQrScanner);
    $('manual-id-input').addEventListener('input', renderScanManualResults);
    $('manual-id-form').addEventListener('submit', e => {
      e.preventDefault();
      const val = $('manual-id-input').value.trim();
      const matches = findScanMatches(val);
      if (matches.length === 1) {
        handleScannedCode(matches[0].id);
      } else if (matches.length > 1) {
        renderScanManualResults();
        toast('Ditemukan ' + matches.length + ' peserta. Ketuk nama yang sesuai.');
      } else {
        handleScannedCode(val);
      }
    });

    $('tes-search').addEventListener('input', renderTesList);
    const tsf = $('tes-filter-shift'); if (tsf) tsf.addEventListener('change', renderTesList);
    $('tes-filter-status').addEventListener('change', renderTesList);

    $('btn-back-from-grade').addEventListener('click', () => showView(state.gradeReturnView || (state.session && state.session.level === 'ADMIN' ? 'rekap' : 'tes')));
    $('grade-subject-select').addEventListener('change', e => {
      state.activeSubject = e.target.value;
      renderGradingForm();
    });
    $('grade-direct-total').addEventListener('input', e => {
      state.directTotal = e.target.value;
      updateTotalDisplay();
    });
    $('btn-save-grade').addEventListener('click', () => saveCurrentGrade('FREE'));
    const btnProses = $('btn-mark-proses');
    if (btnProses) btnProses.addEventListener('click', () => saveCurrentGrade(getActiveStatusCode(currentSubjectForRole())));
    $('btn-reset-perfect').addEventListener('click', () => {
      const subj = currentSubjectForRole();
      (RUBRICS[subj] || []).forEach(item => { state.draftScores[item.key] = item.max; });
      state.directTotal = '';
      $('grade-direct-total').value = '';
      const container = $('grade-rubric-container');
      (RUBRICS[subj] || []).forEach(item => {
        const row = container.querySelector('[data-row-key="' + CSS.escape(item.key) + '"]');
        if (row) {
          row.classList.remove('deducted');
          const lbl = row.querySelector('[data-val-for="' + CSS.escape(item.key) + '"]');
          if (lbl) lbl.textContent = String(item.max);
          const minusBtn = row.querySelector('.minus');
          const plusBtn = row.querySelector('.plus');
          if (minusBtn) minusBtn.disabled = false;
          if (plusBtn) plusBtn.disabled = true;
        }
      });
      updateTotalDisplay();
      toast('Semua indikator direset ke nilai sempurna');
    });
    
    $('btn-flush-queue').addEventListener('click', flushQueue);
    window.addEventListener('online', () => {
      if (state.pendingQueue && state.pendingQueue.length > 0 && state.apiUrl) {
        toast('Sinyal kembali! Mengirim ' + state.pendingQueue.length + ' nilai tersimpan...');
        flushQueue();
      }
    });
    if (navigator.onLine && state.pendingQueue && state.pendingQueue.length > 0 && state.apiUrl) {
      setTimeout(() => flushQueue(), 1500);
    }

    $('hasil-search').addEventListener('input', renderHasilList);
    $('hasil-subject-filter').addEventListener('change', renderHasilList);
    const btnAdminCsv = $('btn-admin-export-csv');
    if (btnAdminCsv) btnAdminCsv.addEventListener('click', exportAdminCsvBackup);
    const btnTheme = $('btn-toggle-theme');
    if (btnTheme) btnTheme.addEventListener('click', toggleTheme);
    const selTheme = $('admin-theme-select');
    if (selTheme) selTheme.addEventListener('change', e => applyTheme(e.target.value));
    applyTheme(getCurrentTheme());

    $('monitor-search').addEventListener('input', renderRekap);
    const aSedangSearch = $('admin-sedang-search');
    if (aSedangSearch) aSedangSearch.addEventListener('input', () => { if (typeof renderAdminSedangUjian === 'function') renderAdminSedangUjian(); });
    const aTertinggalSearch = $('admin-tertinggal-search');
    if (aTertinggalSearch) aTertinggalSearch.addEventListener('input', () => { if (typeof renderAdminTertinggalCard === 'function') renderAdminTertinggalCard(); });
    const aSedangRefresh = $('btn-admin-sedang-refresh');
    if (aSedangRefresh) aSedangRefresh.addEventListener('click', async () => {
      if (typeof syncData === 'function') await syncData(false);
      if (typeof renderAdminSedangUjian === 'function') renderAdminSedangUjian();
    });
    
    const aLembSearch = $('admin-lembaga-search');
    if (aLembSearch) aLembSearch.addEventListener('input', renderAdminLembaga);
    const bSaveLemb = $('btn-save-lembaga');
    if (bSaveLemb) bSaveLemb.addEventListener('click', saveLembagaEdit);
    const bCloseLemb = $('btn-close-lembaga');
    if (bCloseLemb) bCloseLemb.addEventListener('click', () => $('modal-edit-lembaga').classList.add('hidden'));
    const bSaveWave = $('btn-save-active-wave');
    if (bSaveWave) bSaveWave.addEventListener('click', saveActiveWaveSetting);

    
    const bScanLogin = $('btn-scan-qr-login');
    if (bScanLogin) bScanLogin.addEventListener('click', startLoginQrScanner);
    const bStopLogin = $('btn-stop-qr-login');
    if (bStopLogin) bStopLogin.addEventListener('click', stopLoginQrScanner);
    
    const bRefAkun = $('btn-refresh-akun');
    if (bRefAkun) bRefAkun.addEventListener('click', fetchAdminUsers);
    const bCloseQr = $('btn-close-show-qr');
    if (bCloseQr) bCloseQr.addEventListener('click', () => $('modal-show-qr').classList.add('hidden'));
    const bGenTok = $('btn-gen-token');
    if (bGenTok) bGenTok.addEventListener('click', () => {
      $('edit-akun-pass').value = generateRandomToken(state.editingUsername);
    });
    const bSaveAkun = $('btn-save-akun');
    if (bSaveAkun) bSaveAkun.addEventListener('click', saveAkunEdit);
    const bCloseAkun = $('btn-close-akun');
    if (bCloseAkun) bCloseAkun.addEventListener('click', () => $('modal-edit-akun').classList.add('hidden'));

    const bSavePes = $('btn-save-peserta');
    if (bSavePes) bSavePes.addEventListener('click', savePesertaEdit);
    const bClosePes = $('btn-close-peserta');
    if (bClosePes) bClosePes.addEventListener('click', () => $('modal-edit-peserta').classList.add('hidden'));

    // PWA Imaginary History (tombol Kembali HP tidak langsung menutup aplikasi)
    let lastBackPress = 0;
    window.addEventListener('popstate', event => {
      const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
      if (openModal) {
        openModal.classList.add('hidden');
        history.pushState({ view: state.currentView }, '', '#' + state.currentView);
        return;
      }
      if (!state.session) return;
      if (state.currentView === 'grade') {
        showView(state.session && state.session.level === 'ADMIN' ? 'rekap' : 'tes', true);
        return;
      }
      const target = event.state && event.state.view;
      if (target && target !== state.currentView) {
        showView(target, true);
        return;
      }
      if (state.currentView !== 'home') {
        showView('home', true);
        return;
      }
      const now = Date.now();
      if (now - lastBackPress > 2000) {
        lastBackPress = now;
        history.pushState({ view: 'home' }, '', '#home');
        toast('Tekan sekali lagi untuk keluar');
      }
    });

    const aPesSearch = $('admin-peserta-search');
    if (aPesSearch) aPesSearch.addEventListener('input', renderAdminPeserta);
    

  }

  safeLoad();
  seedDemoGradesIfEmpty();
  renderQuickRoleChips();
  bindEvents();
  if (state.session) {
    enterApp();
  }
  syncFromApi(true);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  (function initPwaInstallBanner() {
    const DISMISS_KEY = 'ebtaq_pwa_install_dismissed_v1';
    const banner = document.getElementById('pwa-install-banner');
    const descEl = document.getElementById('pwa-install-desc');
    const installBtn = document.getElementById('btn-pwa-install');
    const dismissBtn = document.getElementById('btn-pwa-dismiss');
    if (!banner || !installBtn || !dismissBtn) return;

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
    if (isStandalone) return;

    const isDismissed = () => {
      try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch (_) { return false; }
    };
    const setDismissed = () => {
      try { localStorage.setItem(DISMISS_KEY, '1'); } catch (_) {}
    };
    const syncPosition = () => {
      const chrome = document.getElementById('app-chrome');
      const isMobile = window.innerWidth < 768;
      const hasBottomNav = isMobile && chrome && !chrome.classList.contains('hidden') && chrome.classList.contains('is-penguji');
      banner.classList.toggle('above-nav', !!hasBottomNav);
    };
    const hideBanner = () => banner.classList.add('hidden');
    const showBanner = () => {
      if (isDismissed()) return;
      syncPosition();
      banner.classList.remove('hidden');
    };

    let deferredPrompt = null;

    window.addEventListener('resize', () => {
      if (!banner.classList.contains('hidden')) syncPosition();
    });

    const chrome = document.getElementById('app-chrome');
    if (chrome && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        if (!banner.classList.contains('hidden')) syncPosition();
      }).observe(chrome, { attributes: true, attributeFilter: ['class'] });
    }

    dismissBtn.addEventListener('click', () => {
      setDismissed();
      hideBanner();
    });

    // Android / Chromium
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (descEl) descEl.textContent = 'Akses cepat, layar penuh, & stabil saat ujian.';
      installBtn.classList.remove('hidden');
      showBanner();
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      installBtn.disabled = true;
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          hideBanner();
        }
      } catch (_) {}
      deferredPrompt = null;
      installBtn.disabled = false;
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      setDismissed();
      hideBanner();
    });

    // iOS Safari (tidak memicu beforeinstallprompt)
    const ua = navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
    if (isIos && isSafari && !isDismissed()) {
      if (descEl) descEl.textContent = 'Ketuk Bagikan (↑) lalu pilih "Tambah ke Layar Utama".';
      installBtn.classList.add('hidden');
      setTimeout(showBanner, 1200);
    }
  })();


