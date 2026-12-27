/* E-EBTAQ Penguji - Modul Kamera & Pemindai QR Code */
'use strict';

  // ==================== SCAN QR ====================
  function renderScanView() {
    $('scan-subject-badge').textContent = state.session.level === 'ADMIN'
      ? 'Admin • ' + state.activeSubject
      : state.session.level;

    // Langsung aktifkan kamera saat halaman Scan QR dibuka (tanpa perlu klik 2x)
    setTimeout(() => {
      if (state.currentView === 'scan' && !state.qrRunning) startQrScanner();
    }, 150);

    const sim = $('sim-qr-list');
    if (!sim) return;
    sim.innerHTML = state.participants.slice(0, 4).map(p =>
      `<button type="button" class="chip" data-id="${esc(p.id)}">${esc(p.id)} • ${esc(p.nama.split(' ')[0])}</button>`
    ).join('');
    sim.querySelectorAll('.chip').forEach(btn => {
      btn.addEventListener('click', () => handleScannedCode(btn.dataset.id));
    });
  }

  function startQrScanner() {
    if (typeof Html5Qrcode === 'undefined') {
      $('qr-status-text').textContent = 'Library scanner belum termuat. Gunakan cari manual atau tombol simulasi di bawah.';
      toast('Scanner tidak tersedia');
      return;
    }
    if (state.qrRunning) return;

    try {
      state.qrScanner = new Html5Qrcode('qr-reader');
      $('qr-placeholder').classList.add('hidden');
      $('btn-start-scan').disabled = true;
      $('btn-stop-scan').disabled = false;

      state.qrScanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(150, Math.min(240, Math.floor(minEdge * 0.65)));
            return { width: size, height: size };
          }
        },
        decodedText => {
          stopQrScanner();
          handleScannedCode(decodedText);
        },
        () => {}
      ).then(() => {
        state.qrRunning = true;
      }).catch(() => {
        $('qr-placeholder').classList.remove('hidden');
        $('qr-status-text').textContent = 'Izin kamera tidak tersedia di halaman ini. Gunakan pencarian ID atau simulasi scan di bawah.';
        $('btn-start-scan').disabled = false;
        $('btn-stop-scan').disabled = true;
        toast('Kamera tidak dapat diakses');
      });
    } catch (e) {
      $('qr-placeholder').classList.remove('hidden');
      $('btn-start-scan').disabled = false;
      $('btn-stop-scan').disabled = true;
    }
  }

  function stopQrScanner() {
    if (state.qrScanner && state.qrRunning) {
      state.qrScanner.stop().then(() => {
        try { state.qrScanner.clear(); } catch (e) {}
      }).catch(() => {});
    }
    state.qrRunning = false;
    $('btn-start-scan').disabled = false;
    $('btn-stop-scan').disabled = true;
    $('qr-placeholder').classList.remove('hidden');
  }

  function handleScannedCode(rawText) {
    const clean = String(rawText || '').trim().toUpperCase();
    if (!clean) return;
    const found = state.participants.find(p => p.id.toUpperCase() === clean);
    if (!found) {
      toast('ID "' + clean + '" tidak ditemukan');
      return;
    }
    const isAdmin = state.session.level === 'ADMIN';
    if (!isAdmin && state.activeWave && found.gelombang !== state.activeWave) {
      toast('Peserta ini dijadwalkan di ' + found.gelombang + ' (bukan hari ini)');
      return;
    }
    const mySubj = currentSubjectForRole();
    const busyAt = findOtherActiveSubject(found.id, mySubj);
    if (!isAdmin && busyAt) {
      toast('⏳ Peserta sedang ujian di ' + busyAt + '. Tunggu selesai dulu.');
      return;
    }
    toast('Peserta ditemukan: ' + found.nama);
    openGrading(found.id, true);
  }

