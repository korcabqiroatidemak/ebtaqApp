/* E-EBTAQ Penguji - Modul Monitoring & Rekap Khusus Admin */
'use strict';

  // ==================== REKAP & MONITORING MATRIX (ADMIN) ====================
  function populateMonitorFilters() {
    updatePesertaFilterBadge();
    bindPesertaFilterDrawerEvents();
  }

  let monDetailState = { subj: '', bucket: '', items: [] };

  function openMonitorDetailModal(subj, bucket, items) {
    const modal = $('modal-monitor-detail');
    if (!modal) return;
    monDetailState = { subj, bucket, items };
    const labels = {
      sudah: 'Sudah Ujian',
      sedang: 'Sedang Ujian',
      belum: 'Belum Ujian di ' + subj,
      tk: 'Tanpa Keterangan (Semua Mapel 0 / Belum Di-scan)'
    };
    const titleEl = $('mon-detail-title');
    const subEl = $('mon-detail-sub');
    if (titleEl) titleEl.textContent = (bucket === 'tk' ? 'Tanpa Keterangan' : subj + ' • ' + (labels[bucket] || bucket));
    if (subEl) subEl.textContent = items.length + ' peserta sesuai filter aktif';
    const searchEl = $('mon-detail-search');
    if (searchEl) searchEl.value = '';
    renderMonitorDetailRows();
    modal.classList.remove('hidden');

    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      const closeBtn = $('btn-close-mon-detail');
      if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
      modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden'); });
      if (searchEl) searchEl.addEventListener('input', renderMonitorDetailRows);
    }
  }

  function renderMonitorDetailRows() {
    const body = $('mon-detail-body');
    if (!body) return;
    const q = ($('mon-detail-search')?.value || '').trim().toLowerCase();
    const filtered = (monDetailState.items || []).filter(item =>
      !q ||
      String(item.noUrut || '').toLowerCase().includes(q) ||
      String(item.nama || '').toLowerCase().includes(q) ||
      String(item.id || '').toLowerCase().includes(q) ||
      String(item.lembaga || '').toLowerCase().includes(q)
    );
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--muted);">Tidak ada peserta yang cocok.</td></tr>';
      return;
    }
    body.innerHTML = filtered.map(item => `<tr>
      <td style="text-align:center; font-weight:700; color:var(--gold);">${esc(item.noUrut || '–')}</td>
      <td>
        <div style="font-weight:700; font-size:13px;">${esc(item.nama)}</div>
        <div style="font-size:11px; color:var(--muted);">${esc(item.id)}${item.lembaga ? ' • ' + esc(item.lembaga) : ''}</div>
      </td>
      <td style="text-align:center; font-weight:700; white-space:nowrap;">${item.scoreText}</td>
      <td style="text-align:center;"><button type="button" class="btn btn-gold btn-sm" style="width:auto; padding:4px 9px; font-size:11.5px;" data-mon-open="${esc(item.id)}">Buka</button></td>
    </tr>`).join('');
    body.querySelectorAll('[data-mon-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = $('modal-monitor-detail');
        if (modal) modal.classList.add('hidden');
        if (state.session && state.session.level === 'ADMIN' && monDetailState.subj) {
          state.activeSubject = monDetailState.subj;
        }
        openGrading(btn.dataset.monOpen);
      });
    });
  }

  let lastMonitorRows = [];

  let monitorKpiDelegated = false;
  function bindMonitorHeaderKpiClicks() {
    if (monitorKpiDelegated) return;
    monitorKpiDelegated = true;
    document.addEventListener('click', e => {
      const th = e.target && e.target.closest ? e.target.closest('.mon-th-kpi[data-kpi-subj]') : null;
      if (!th) return;
      e.preventDefault();
      e.stopPropagation();
      openMonitorSubjectKpiModal(th.dataset.kpiSubj);
    });
  }

  function openMonitorSubjectKpiModal(subj) {
    const modal = $('modal-monitor-kpi');
    if (!modal) return;
    const rows = (Array.isArray(lastMonitorRows) && lastMonitorRows.length)
      ? lastMonitorRows
      : (state.participants || []).filter(p => matchesSharedPesertaFilter(p));
    const total = rows.length;
    const PASS_MIN = 6.0;

    let graded = 0;
    let passCount = 0;
    let failCount = 0;
    let tkCount = 0;
    let sum = 0;
    let avgDenom = 0;
    let maxScore = -1;

    if (subj === 'ALL') {
      rows.forEach(p => {
        const pid = String(p.id);
        let allFree = true;
        let anyFail = false;
        let hasAnyPos = false;
        SUBJECT_NAMES.forEach(s => {
          const g = getGrade(s, pid);
          if (!g) {
            allFree = false;
          } else {
            const sc = Number(g.total) || 0;
            if (sc > 0) hasAnyPos = true;
            if (g.status === 'FREE') {
              sum += sc;
              avgDenom++;
              if (sc > maxScore) maxScore = sc;
              if (sc < PASS_MIN) anyFail = true;
            } else {
              allFree = false;
            }
          }
        });
        if (!hasAnyPos) tkCount++;
        if (allFree) {
          graded++;
          if (anyFail) failCount++;
          else passCount++;
        }
      });
    } else {
      rows.forEach(p => {
        const g = getGrade(subj, String(p.id));
        if (!g) {
          tkCount++;
          return;
        }
        graded++;
        if (g.status === 'FREE') {
          const sc = Number(g.total) || 0;
          sum += sc;
          avgDenom++;
          if (sc > maxScore) maxScore = sc;
          if (sc >= PASS_MIN) passCount++;
          else failCount++;
        }
      });
    }

    const ungraded = Math.max(0, total - graded);
    const pct = total ? Math.round((graded / total) * 100) : 0;
    const hasFilter = PESERTA_FILTER_DEFS.some(d => pesertaFilterState[d.key].size > 0);
    const scopeLabel = hasFilter ? 'Sesuai Filter Aktif' : 'Semua Gelombang';

    $('mkpi-title').textContent = subj === 'ALL' ? 'KPI Gabungan (8 Mapel)' : 'KPI ' + subj;
    $('mkpi-sub').textContent = scopeLabel + ' • ' + total + ' peserta';
    $('mkpi-graded').textContent = String(graded);
    $('mkpi-total').textContent = String(total);
    $('mkpi-ungraded').textContent = String(ungraded);
    $('mkpi-progress-bar').style.width = pct + '%';
    $('mkpi-pass').textContent = String(passCount);
    $('mkpi-fail').textContent = String(failCount);
    $('mkpi-tk').textContent = String(tkCount);
    $('mkpi-max').textContent = maxScore >= 0 ? maxScore.toFixed(2) : '-';
    $('mkpi-avg').textContent = avgDenom > 0 ? (sum / avgDenom).toFixed(2) : '-';
    $('mkpi-foot').textContent = (subj === 'ALL' ? 'Ringkasan gabungan 8 mata uji' : 'Mata uji ' + subj) + ' • ' + scopeLabel + ' (KKM ≥ 6.0 • maks. 9.0)';

    modal.classList.remove('hidden');
    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      const closeBtn = $('btn-close-mkpi');
      if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
      modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden'); });
    }
  }

  function renderRekap() {
    populateMonitorFilters();
    const PASS_MIN = 6.0;
    const cols = ['Fashohah', 'Tartil', 'Gharib', 'Tajwid', 'DDH', 'SSP', 'Sholat', 'Wudhu'];

    const waveLbl = $('monitor-active-wave-label');
    if (waveLbl) waveLbl.textContent = state.activeWave ? state.activeWave.toUpperCase() : 'SEMUA GELOMBANG';

    // Matrix filter (berbagi Filter Drawer multi-pilih dengan Data Peserta)
    const q = ($('monitor-search') ? $('monitor-search').value : '').trim().toLowerCase();
    const rows = state.participants.filter(p => {
      const mQ = !q || String(p.noUrut || '').toLowerCase().includes(q) || String(p.nama || '').toLowerCase().includes(q) || String(p.id || '').toLowerCase().includes(q) || String(p.lembaga || '').toLowerCase().includes(q);
      return mQ && matchesSharedPesertaFilter(p);
    });

    lastMonitorRows = rows;
    bindMonitorHeaderKpiClicks();
    const summaryTotalEl = $('rekap-summary-total');
    const hasActiveFilter = PESERTA_FILTER_DEFS.some(d => pesertaFilterState[d.key].size > 0);
    if (summaryTotalEl) summaryTotalEl.textContent = rows.length + ' peserta' + (hasActiveFilter ? ' (Filter)' : ' (Semua)');

    // Definisi Tanpa Keterangan (TK): seluruh 8 mapel belum ada nilai atau semuanya 0
    const tkSet = new Set();
    let pesertaProses = 0;
    let pesertaSelesai = 0;
    rows.forEach(p => {
      let hasAnyPositive = false;
      let allDone = true;
      let inProgress = false;
      for (const subj of cols) {
        const g = getGrade(subj, p.id);
        if (!g) {
          allDone = false;
        } else {
          if ((Number(g.total) || 0) > 0) hasAnyPositive = true;
          if (g.status !== 'FREE') { allDone = false; inProgress = true; }
        }
      }
      if (!hasAnyPositive) tkSet.add(String(p.id));
      if (inProgress) pesertaProses++;
      else if (allDone && hasAnyPositive) pesertaSelesai++;
    });

    // Ringkasan per Mata Uji (strictly following rows / filter aktif)
    let totalFree = 0;
    const totalSlots = rows.length * cols.length;
    const bucketsBySubj = {};

    const sortedRows = rows.slice().sort((a, b) => {
      const na = parseInt(a.noUrut, 10);
      const nb = parseInt(b.noUrut, 10);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });

    const tbody = $('rekap-table-body');
    tbody.innerHTML = SUBJECT_NAMES.map(s => {
      const b = { sudah: [], sedang: [], belum: [], tk: [] };
      const freeScores = [];

      sortedRows.forEach(p => {
        const pid = String(p.id);
        const g = getGrade(s, pid);
        const base = { id: pid, noUrut: p.noUrut || '', nama: p.nama || pid, lembaga: p.lembaga || '' };
        if (tkSet.has(pid)) {
          b.tk.push(Object.assign(base, { scoreText: g ? (Number(g.total) || 0).toFixed(2) : '–' }));
          return;
        }
        if (!g) {
          b.belum.push(Object.assign(base, { scoreText: '–' }));
        } else if (g.status !== 'FREE') {
          b.sedang.push(Object.assign(base, { scoreText: (Number(g.total) || 0).toFixed(2) }));
        } else {
          const sc = Number(g.total) || 0;
          if (sc > 0) freeScores.push(sc);
          b.sudah.push(Object.assign(base, { scoreText: sc.toFixed(2) }));
        }
      });

      bucketsBySubj[s] = b;
      totalFree += b.sudah.length;
      const thCntEl = $('mon-cnt-' + s);
      if (thCntEl) thCntEl.textContent = '(' + b.sudah.length + '/' + rows.length + ')';
      const sum = freeScores.reduce((a, v) => a + v, 0);
      const avg = freeScores.length ? (sum / freeScores.length).toFixed(2) : '-';
      const max = freeScores.length ? Math.max(...freeScores).toFixed(2) : '-';

      const mkBtn = (bucket, val, color) => `<button type="button" data-mon-subj="${esc(s)}" data-mon-bucket="${bucket}" style="background:transparent; border:none; padding:2px 6px; border-radius:6px; cursor:pointer; font-weight:800; color:${val ? color : 'var(--muted)'}; font-size:12.5px;">${val}</button>`;

      return `<tr>
        <td><b>${esc(s)}</b></td>
        <td style="text-align:center;">${mkBtn('sudah', b.sudah.length, '#4ade80')}</td>
        <td style="text-align:center;">${mkBtn('sedang', b.sedang.length, '#facc15')}</td>
        <td style="text-align:center;">${mkBtn('belum', b.belum.length, '#94a3b8')}</td>
        <td style="text-align:center;">${mkBtn('tk', b.tk.length, '#f87171')}</td>
        <td style="text-align:center; color:var(--gold); font-weight:700;">${avg}</td>
        <td style="text-align:center;">${max}</td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-mon-subj]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.monSubj;
        const bucket = btn.dataset.monBucket;
        const items = (bucketsBySubj[s] && bucketsBySubj[s][bucket]) || [];
        openMonitorDetailModal(s, bucket, items);
      });
    });

    const slotPct = totalSlots ? Math.round((totalFree / totalSlots) * 100) : 0;
    const thAllEl = $('mon-cnt-ALL');
    if (thAllEl) thAllEl.textContent = '(' + pesertaSelesai + '/' + rows.length + ')';

    $('rekap-cards').innerHTML = `
      <div class="stat-box">
        <div class="stat-label">Progres Mapel (${slotPct}%)</div>
        <div class="stat-value" style="color:var(--gold);">${totalFree}<span style="font-size:12px; color:var(--muted); font-weight:600;"> / ${totalSlots}</span></div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Lengkap 8/8</div>
        <div class="stat-value" style="color:#4ade80;">${pesertaSelesai}<span style="font-size:12px; color:var(--muted); font-weight:600;"> / ${rows.length}</span></div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Sedang Ujian</div>
        <div class="stat-value" style="color:#facc15;">${pesertaProses}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Tanpa Ket.</div>
        <div class="stat-value" style="color:#f87171;">${tkSet.size}</div>
      </div>
    `;

    const mBody = $('monitor-matrix-body');
    if (rows.length === 0) {
      mBody.innerHTML = '<tr><td colspan="11" style="text-align:center; padding:24px; color:var(--muted);">Tidak ada peserta sesuai filter.</td></tr>';
      return;
    }

    // Kelompokkan berdasarkan Asal Lembaga (dengan pembatas & jumlah peserta seperti AppSheet)
    const groups = new Map();
    rows.forEach(p => {
      const key = String(p.lembaga || '').trim() || 'Tanpa Lembaga';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });
    const sortedGroupNames = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id'));

    const htmlParts = [];
    sortedGroupNames.forEach(lembName => {
      const members = groups.get(lembName).slice().sort((a, b) => {
        const na = parseInt(a.noUrut, 10);
        const nb = parseInt(b.noUrut, 10);
        if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
        return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
      });

      htmlParts.push(`<tr class="monitor-group-row">
        <td colspan="11">
          <span class="monitor-group-title">${esc(lembName)}</span>
          <span class="monitor-group-count">${members.length}</span>
        </td>
      </tr>`);

      members.forEach(p => {
        let allFree = true;
        let anyFail = false;
        let anyProses = false;

        const cellsHtml = cols.map(subj => {
          const g = getGrade(subj, p.id);
          if (!g) {
            allFree = false;
            return `<td class="matrix-cell st-empty" data-id="${esc(p.id)}" data-subj="${subj}" title="Belum diuji — klik untuk input">–</td>`;
          }
          const score = Number(g.total) || 0;
          if (g.status !== 'FREE') {
            allFree = false;
            anyProses = true;
            return `<td class="matrix-cell st-proses" data-id="${esc(p.id)}" data-subj="${subj}" title="Sedang ujian ${subj}">⏳ ${score.toFixed(2)}</td>`;
          }
          if (score < PASS_MIN) {
            anyFail = true;
            return `<td class="matrix-cell st-fail" data-id="${esc(p.id)}" data-subj="${subj}" title="Selesai — di bawah KKM 6.0">✕ ${score.toFixed(2)}</td>`;
          }
          return `<td class="matrix-cell st-pass" data-id="${esc(p.id)}" data-subj="${subj}" title="Selesai — Lulus">✓ ${score.toFixed(2)}</td>`;
        }).join('');

        let statusCell = '<td class="matrix-cell st-empty">–</td>';
        if (anyProses) statusCell = '<td class="matrix-cell st-proses">⏳ Ujian</td>';
        else if (allFree && anyFail) statusCell = '<td class="matrix-cell st-fail">✕ TL</td>';
        else if (allFree) statusCell = '<td class="matrix-cell st-pass">✓ L</td>';

        const bioNo = String(p.noUrut || '').trim() || '–';
        htmlParts.push(`<tr>
          <td style="text-align:center; color:var(--muted); font-variant-numeric:tabular-nums;">${esc(bioNo)}</td>
          <td>
            <div style="font-weight:700;">${esc(p.nama)}</div>
            <div style="font-size:10.5px; color:var(--muted);">${esc(p.gelombang)} • ${esc(p.shift)}</div>
          </td>
          ${cellsHtml}
          ${statusCell}
        </tr>`);
      });
    });

    mBody.innerHTML = htmlParts.join('');
    if (typeof updateSedangUjianBadge === 'function') updateSedangUjianBadge();

    mBody.querySelectorAll('.matrix-cell[data-id]').forEach(td => {
      td.addEventListener('click', () => {
        if (state.session.level === 'ADMIN') state.activeSubject = td.dataset.subj;
        openGrading(td.dataset.id);
      });
    });
  }



  let sedangUjianSubjectFilter = 'ALL';

  function collectSedangUjianEntries() {
    const pMap = new Map();
    (state.participants || []).forEach(p => { if (p && p.id) pMap.set(String(p.id), p); });
    const rows = [];
    SUBJECT_NAMES.forEach(subj => {
      const bag = state.grades[subj] || {};
      Object.values(bag).forEach(g => {
        if (!g || !g.id || g.status === 'FREE') return;
        const pid = String(g.id);
        const p = pMap.get(pid) || { id: pid, nama: g.nama || pid, lembaga: '', noUrut: '', gelombang: '', shift: '' };
        rows.push({
          id: pid,
          noUrut: p.noUrut || '',
          nama: p.nama || g.nama || pid,
          lembaga: p.lembaga || '',
          gelombang: p.gelombang || '',
          shift: p.shift || '',
          subject: subj,
          status: g.status || '',
          total: Number(g.total) || 0,
          updatedAt: g.updatedAt || '',
          scores: g.scores || {},
          isDirect: !!g.isDirect
        });
      });
    });
    rows.sort((a, b) => {
      const na = parseInt(a.noUrut, 10);
      const nb = parseInt(b.noUrut, 10);
      if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
      return String(a.subject).localeCompare(String(b.subject)) || String(a.nama).localeCompare(String(b.nama));
    });
    return rows;
  }

  function updateSedangUjianBadge() {
    const badge = $('drawer-sedang-badge');
    if (!badge) return;
    const count = collectSedangUjianEntries().length;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count === 0);
  }

  function renderAdminSedangUjian() {
    const body = $('admin-sedang-body');
    const chipsEl = $('admin-sedang-chips');
    const countEl = $('admin-sedang-count');
    if (!body) return;

    const allRows = collectSedangUjianEntries();
    updateSedangUjianBadge();
    renderAdminBeritaAcaraCard();
    renderAdminTertinggalCard();

    const perSubj = {};
    SUBJECT_NAMES.forEach(s => { perSubj[s] = 0; });
    allRows.forEach(r => { perSubj[r.subject] = (perSubj[r.subject] || 0) + 1; });

    if (chipsEl) {
      const chipHtml = [];
      const activeAll = sedangUjianSubjectFilter === 'ALL';
      chipHtml.push(`<button type="button" class="btn btn-sm ${activeAll ? 'btn-gold' : 'btn-dark'}" data-sedang-subj="ALL" style="width:auto; padding:5px 10px; font-size:11.5px;">Semua (${allRows.length})</button>`);
      SUBJECT_NAMES.forEach(s => {
        const cnt = perSubj[s] || 0;
        const active = sedangUjianSubjectFilter === s;
        chipHtml.push(`<button type="button" class="btn btn-sm ${active ? 'btn-gold' : 'btn-dark'}" data-sedang-subj="${esc(s)}" style="width:auto; padding:5px 10px; font-size:11.5px; opacity:${cnt || active ? '1' : '0.55'};">${esc(s)} (${cnt})</button>`);
      });
      chipsEl.innerHTML = chipHtml.join('');
      chipsEl.querySelectorAll('[data-sedang-subj]').forEach(btn => {
        btn.addEventListener('click', () => {
          sedangUjianSubjectFilter = btn.dataset.sedangSubj;
          renderAdminSedangUjian();
        });
      });
    }

    const q = ($('admin-sedang-search')?.value || '').trim().toLowerCase();
    const list = allRows.filter(r => {
      if (sedangUjianSubjectFilter !== 'ALL' && r.subject !== sedangUjianSubjectFilter) return false;
      if (!q) return true;
      return String(r.noUrut || '').toLowerCase().includes(q)
        || String(r.nama || '').toLowerCase().includes(q)
        || String(r.id || '').toLowerCase().includes(q)
        || String(r.lembaga || '').toLowerCase().includes(q)
        || String(r.gelombang || '').toLowerCase().includes(q)
        || String(r.shift || '').toLowerCase().includes(q)
        || String(r.subject || '').toLowerCase().includes(q);
    });

    if (countEl) countEl.textContent = allRows.length + ' antrean';

    if (!list.length) {
      body.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--muted);">${allRows.length ? 'Tidak ada peserta yang cocok dengan filter / pencarian.' : 'Semua peserta yang sedang diuji sudah diselesaikan.'}</td></tr>`;
      return;
    }

    body.innerHTML = list.map(r => `<tr>
      <td style="text-align:center; font-weight:700; color:var(--gold); white-space:nowrap;">${esc(r.noUrut || '–')}</td>
      <td>
        <div style="font-weight:700;">${esc(r.nama)}</div>
        <div style="font-size:11.5px; color:var(--muted);">${esc([r.gelombang, r.shift].filter(Boolean).join(' • ') || r.id)}</div>
      </td>
      <td><span class="badge badge-gold" style="white-space:nowrap;">${esc(r.subject)}</span></td>
      <td style="text-align:center; font-weight:800; color:${r.total > 0 ? 'var(--text)' : 'var(--muted)'}; white-space:nowrap;">${r.total.toFixed(2)}</td>
      <td style="text-align:center; white-space:nowrap;">
        <div style="display:inline-flex; gap:4px; align-items:center;">
          <button type="button" class="btn btn-sm" style="width:auto; background:#16a34a; color:#fff; border:none; padding:5px 9px; font-size:11.5px;" data-sedang-done="${esc(r.id)}" data-sedang-s="${esc(r.subject)}">✓ Selesaikan</button>
          <button type="button" class="btn btn-gold btn-sm" style="width:auto; padding:5px 9px; font-size:11.5px;" data-sedang-edit="${esc(r.id)}" data-sedang-s="${esc(r.subject)}">✎ Koreksi</button>
          <button type="button" class="btn btn-dark btn-sm" style="width:auto; padding:5px 9px; font-size:11.5px; color:#f87171;" data-sedang-reset="${esc(r.id)}" data-sedang-s="${esc(r.subject)}">↺ Reset</button>
        </div>
      </td>
    </tr>`).join('');

    body.querySelectorAll('[data-sedang-done]').forEach(btn => {
      btn.addEventListener('click', () => selesaikanSedangUjian(btn.dataset.sedangS, btn.dataset.sedangDone, btn));
    });
    body.querySelectorAll('[data-sedang-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.session && state.session.level === 'ADMIN') state.activeSubject = btn.dataset.sedangS;
        openGrading(btn.dataset.sedangEdit);
      });
    });
    body.querySelectorAll('[data-sedang-reset]').forEach(btn => {
      btn.addEventListener('click', () => resetSedangUjian(btn.dataset.sedangS, btn.dataset.sedangReset, btn));
    });
  }

  async function selesaikanSedangUjian(subj, pid, btn) {
    const existing = getGrade(subj, pid);
    if (!existing) return;
    const p = state.participants.find(x => String(x.id) === String(pid)) || { id: pid, nama: existing.nama || pid };
    const total = Number(existing.total) || 0;
    if (btn) { btn.disabled = true; btn.textContent = '...'; }

    const payload = {
      action: 'saveGrade',
      subject: subj,
      id: pid,
      nama: p.nama,
      scores: existing.isDirect ? {} : Object.assign({}, existing.scores || {}),
      total: total,
      status: 'FREE',
      isDirect: !!existing.isDirect,
      penilai: (state.session && state.session.user) || 'ADMIN',
      updatedAt: new Date().toISOString()
    };

    setGradeLocal(subj, pid, payload);

    if (state.apiUrl) {
      try {
        const res = await fetch(state.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data && (data.success || data.ok)) {
          toast(p.nama + ' (' + subj + ') ditandai selesai.');
        } else {
          enqueueOffline(payload);
          toast('Disimpan lokal (antre sinkronisasi).');
        }
      } catch (e) {
        enqueueOffline(payload);
        toast('Offline: perubahan masuk antrean sinkronisasi.');
      }
    } else {
      toast(p.nama + ' (' + subj + ') ditandai selesai.');
    }

    renderAdminSedangUjian();
  }

  async function resetSedangUjian(subj, pid, btn) {
    if (!state.session || state.session.level !== 'ADMIN') return;
    const p = state.participants.find(x => String(x.id) === String(pid)) || { id: pid, nama: pid };
    if (!confirm('Reset status & nilai ' + p.nama + ' pada mata uji ' + subj + ' agar kembali netral (belum ujian)?')) return;
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'resetGrade',
          subject: subj,
          id: pid,
          requester: state.session.user
        })
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        if (data.deleted === false) {
          toast('Baris ID ' + pid + ' tidak ditemukan di sheet ' + subj + '.');
        } else {
          if (state.grades[subj]) delete state.grades[subj][pid];
          safeSave();
          const cnt = data.deletedCount || 1;
          toast('Status ' + p.nama + ' di ' + subj + ' direset (' + cnt + ' baris dihapus).');
        }
      } else {
        toast('Gagal reset: ' + ((data && data.error) || 'Periksa api-penguji.gs'));
      }
    } catch (e) {
      toast('Gagal terhubung ke server saat reset.');
    }
    renderAdminSedangUjian();
  }


  function renderAdminBeritaAcaraCard() {
    const body = $('admin-ba-body');
    const countEl = $('admin-ba-count');
    const waveEl = $('admin-ba-wave-label');
    if (!body) return;

    const activeWave = String(state.activeWave || '').trim().toLowerCase();
    if (waveEl) waveEl.textContent = state.activeWave ? state.activeWave : 'Semua Gelombang';

    const list = (state.participants || []).filter(p => {
      const baVal = (typeof cleanBeritaAcara === 'function') ? cleanBeritaAcara(p && p.beritaAcara) : String((p && p.beritaAcara) || '').trim();
      if (!p || !baVal) return false;
      if (!activeWave) return true;
      return String(p.gelombang || '').trim().toLowerCase() === activeWave;
    }).sort((a, b) => {
      const na = parseInt(a.noUrut, 10);
      const nb = parseInt(b.noUrut, 10);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });

    if (countEl) countEl.textContent = list.length + ' peserta';

    if (!list.length) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--muted);">Tidak ada peserta dengan Berita Acara di gelombang aktif.</td></tr>';
      return;
    }

    const PASS_MIN = 6.0;
    body.innerHTML = list.map(p => {
      const pid = String(p.id);
      let doneCount = 0;
      let failSubjs = [];
      let lowestSubj = SUBJECT_NAMES[0];
      let lowestScore = 999;

      SUBJECT_NAMES.forEach(s => {
        const g = getGrade(s, pid);
        if (g) {
          const sc = Number(g.total) || 0;
          if (sc < lowestScore) { lowestScore = sc; lowestSubj = s; }
          if (g.status === 'FREE') doneCount++;
          if (sc > 0 && sc < PASS_MIN) failSubjs.push(s + ' (' + sc.toFixed(2) + ')');
        }
      });

      const statusHtml = failSubjs.length
        ? `<div style="color:#f87171; font-weight:800; font-size:12px;">${doneCount}/8 • ${failSubjs.length} merah</div><div style="font-size:11px; color:#fca5a5;">${esc(failSubjs.join(', '))}</div>`
        : (doneCount === SUBJECT_NAMES.length
          ? `<span style="color:#4ade80; font-weight:800; font-size:12px;">✓ 8/8 Lulus</span>`
          : `<span style="color:var(--muted); font-weight:700; font-size:12px;">${doneCount}/8 selesai</span>`);

      const baText = String(p.beritaAcara || '').trim();
      const isRem = /remidial|remedial|mengulang|wajib\s*lulus/i.test(baText);

      return `<tr>
        <td style="text-align:center; font-weight:700; color:var(--gold); white-space:nowrap;">${esc(p.noUrut || '–')}</td>
        <td>
          <div style="font-weight:700;">${esc(p.nama)}</div>
          <div style="font-size:11.5px; color:var(--muted);">${esc(p.id)}${p.lembaga ? ' • ' + esc(p.lembaga) : ''}</div>
        </td>
        <td>
          <span class="badge" style="white-space:normal; text-align:left; background:${isRem ? 'rgba(239,68,68,0.18)' : 'rgba(249,115,22,0.18)'}; color:${isRem ? '#fecaca' : '#fdba74'}; border:1px solid ${isRem ? 'rgba(248,113,113,0.55)' : 'rgba(249,115,22,0.45)'};">${esc(baText)}</span>
        </td>
        <td>${statusHtml}</td>
        <td style="text-align:center;">
          <button type="button" class="btn btn-gold btn-sm" style="width:auto; padding:5px 10px; font-size:11.5px;" data-ba-edit="${esc(pid)}" data-ba-subj="${esc(lowestSubj)}">✎ Koreksi</button>
        </td>
      </tr>`;
    }).join('');

    body.querySelectorAll('[data-ba-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.session && state.session.level === 'ADMIN') state.activeSubject = btn.dataset.baSubj;
        openGrading(btn.dataset.baEdit);
      });
    });
  }


  let tertinggalWaveFilter = 'ALL';

  function parseWaveNumber(w) {
    const m = String(w || '').match(/\d+/);
    return m ? parseInt(m[0], 10) : NaN;
  }

  function renderAdminTertinggalCard() {
    const body = $('admin-tertinggal-body');
    const countEl = $('admin-tertinggal-count');
    const waveEl = $('admin-tertinggal-wave-label');
    const chipsEl = $('admin-tertinggal-chips');
    if (!body) return;

    const activeWaveStr = String(state.activeWave || '').trim();
    const activeWaveNum = parseWaveNumber(activeWaveStr);
    if (waveEl) waveEl.textContent = activeWaveStr || '(belum diatur)';

    if (!Number.isFinite(activeWaveNum)) {
      if (countEl) countEl.textContent = '0 peserta';
      if (chipsEl) chipsEl.innerHTML = '';
      body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--muted);">Atur Gelombang Aktif di menu Pengaturan terlebih dahulu untuk mendeteksi peserta dari gelombang sebelumnya.</td></tr>';
      return;
    }

    const subjShort = {
      Fashohah: 'FSH', Tartil: 'TRL', Gharib: 'GRB', Tajwid: 'TJW',
      DDH: 'DDH', SSP: 'SSP', Sholat: 'SLT', Wudhu: 'WDL'
    };

    const allMissing = [];
    const waveCounts = new Map();

    (state.participants || []).forEach(p => {
      if (!p || !p.id) return;
      const wNum = parseWaveNumber(p.gelombang);
      if (!Number.isFinite(wNum) || wNum >= activeWaveNum) return;

      const pid = String(p.id);
      let doneCount = 0;
      const pendingSubjs = [];

      SUBJECT_NAMES.forEach(s => {
        const g = getGrade(s, pid);
        if (g && g.status === 'FREE') {
          doneCount++;
        } else {
          pendingSubjs.push(s);
        }
      });

      // Sudah lengkap 8/8 FREE => sudah punya status L/TL
      if (doneCount === SUBJECT_NAMES.length) return;

      const wLabel = String(p.gelombang || ('Gelombang ' + wNum)).trim();
      waveCounts.set(wLabel, (waveCounts.get(wLabel) || 0) + 1);
      allMissing.push({
        id: pid,
        noUrut: p.noUrut || '',
        nama: p.nama || pid,
        lembaga: p.lembaga || '',
        gelombang: wLabel,
        waveNum: wNum,
        doneCount,
        pendingSubjs,
        firstPending: pendingSubjs[0] || SUBJECT_NAMES[0]
      });
    });

    allMissing.sort((a, b) => {
      if (a.waveNum !== b.waveNum) return a.waveNum - b.waveNum;
      const na = parseInt(a.noUrut, 10);
      const nb = parseInt(b.noUrut, 10);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return String(a.nama).localeCompare(String(b.nama), 'id');
    });

    if (countEl) countEl.textContent = allMissing.length + ' peserta';

    const waveLabels = Array.from(waveCounts.keys()).sort((a, b) => parseWaveNumber(a) - parseWaveNumber(b));
    if (tertinggalWaveFilter !== 'ALL' && !waveCounts.has(tertinggalWaveFilter)) {
      tertinggalWaveFilter = 'ALL';
    }
    if (chipsEl) {
      if (waveLabels.length) {
        const html = [];
        html.push(`<button type="button" class="btn btn-sm ${tertinggalWaveFilter === 'ALL' ? 'btn-gold' : 'btn-dark'}" data-tert-wave="ALL" style="width:auto; padding:5px 10px; font-size:11.5px;">Semua (${allMissing.length})</button>`);
        waveLabels.forEach(lbl => {
          const active = tertinggalWaveFilter === lbl;
          html.push(`<button type="button" class="btn btn-sm ${active ? 'btn-gold' : 'btn-dark'}" data-tert-wave="${esc(lbl)}" style="width:auto; padding:5px 10px; font-size:11.5px;">${esc(lbl)} (${waveCounts.get(lbl)})</button>`);
        });
        chipsEl.innerHTML = html.join('');
        chipsEl.querySelectorAll('[data-tert-wave]').forEach(btn => {
          btn.addEventListener('click', () => {
            tertinggalWaveFilter = btn.dataset.tertWave;
            renderAdminTertinggalCard();
          });
        });
      } else {
        chipsEl.innerHTML = '';
      }
    }

    const q = ($('admin-tertinggal-search')?.value || '').trim().toLowerCase();
    const list = allMissing.filter(r => {
      if (tertinggalWaveFilter !== 'ALL' && r.gelombang !== tertinggalWaveFilter) return false;
      if (!q) return true;
      return String(r.noUrut || '').toLowerCase().includes(q)
        || String(r.nama || '').toLowerCase().includes(q)
        || String(r.id || '').toLowerCase().includes(q)
        || String(r.lembaga || '').toLowerCase().includes(q)
        || String(r.gelombang || '').toLowerCase().includes(q);
    });

    if (!list.length) {
      body.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--muted);">${allMissing.length ? 'Tidak ada peserta yang cocok dengan filter / pencarian.' : 'Semua peserta gelombang sebelumnya sudah memiliki status L / TL.'}</td></tr>`;
      return;
    }

    body.innerHTML = list.map(r => {
      const missingText = r.pendingSubjs.map(s => subjShort[s] || s).join(', ');
      const statusHtml = r.doneCount === 0
        ? `<div style="color:#f87171; font-weight:800; font-size:12px;">0/8 • Belum hadir</div>`
        : `<div style="color:#fbbf24; font-weight:800; font-size:12px;">${r.doneCount}/8 • Kurang ${r.pendingSubjs.length} mapel</div><div style="font-size:11px; color:var(--muted);">${esc(missingText)}</div>`;

      return `<tr>
        <td style="text-align:center; font-weight:700; color:var(--gold); white-space:nowrap;">${esc(r.noUrut || '–')}</td>
        <td>
          <div style="font-weight:700;">${esc(r.nama)}</div>
          <div style="font-size:11.5px; color:var(--muted);">${esc(r.id)}${r.lembaga ? ' • ' + esc(r.lembaga) : ''}</div>
        </td>
        <td style="text-align:center;"><span class="badge" style="background:rgba(148,163,184,0.16); color:var(--text); border:1px solid rgba(148,163,184,0.35); white-space:nowrap;">${esc(r.gelombang)}</span></td>
        <td>${statusHtml}</td>
        <td style="text-align:center;">
          <button type="button" class="btn btn-gold btn-sm" style="width:auto; padding:5px 10px; font-size:11.5px; white-space:nowrap;" data-tert-open="${esc(r.id)}">✎ Pindah Gel.</button>
        </td>
      </tr>`;
    }).join('');

    body.querySelectorAll('[data-tert-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        openEditPesertaModal(btn.dataset.tertOpen);
        setTimeout(() => {
          const gelInp = $('edit-pes-gel');
          if (gelInp) { gelInp.focus(); gelInp.select && gelInp.select(); }
        }, 60);
      });
    });
  }

  const lembagaFilterState = {
    korcams: new Set(),
    hiddenIds: new Set(),
    hideZero: false,
    cols: {
      kepala: true,
      hp: true,
      peserta: true,
      ekspedisi: false
    }
  };

  function normLembagaKey(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function buildLembagaPesertaStatsMap() {
    const map = new Map();
    const PASS_MIN = 6.0;
    const addTo = (k, outcome) => {
      if (!k) return;
      if (!map.has(k)) map.set(k, { total: 0, l: 0, tl: 0, x: 0 });
      const st = map.get(k);
      st.total++;
      st[outcome]++;
    };
    (state.participants || []).forEach(p => {
      if (!p || !p.id) return;
      const raw = normLembagaKey(p.lembaga);
      if (!raw) return;

      let count = 0;
      let sum = 0;
      let allFree = true;
      let minScore = 999;
      SUBJECT_NAMES.forEach(s => {
        const g = getGrade(s, String(p.id));
        if (g && g.total !== '' && g.total !== undefined && !isNaN(Number(g.total))) {
          const val = Number(g.total);
          sum += val;
          count++;
          if (val < minScore) minScore = val;
          if (g.status !== 'FREE') allFree = false;
        } else {
          allFree = false;
        }
      });

      const outcome = (count === 0 || sum === 0) ? 'x'
        : ((allFree && count === SUBJECT_NAMES.length && minScore >= PASS_MIN) ? 'l' : 'tl');

      addTo(raw, outcome);
      if (raw.includes(' - ')) {
        const afterDash = normLembagaKey(raw.split(' - ').slice(1).join(' - '));
        if (afterDash && afterDash !== raw) addTo(afterDash, outcome);
      }
    });
    return map;
  }

  function getLembagaPesertaStats(statsMap, l) {
    const kTpq = normLembagaKey(l && l.namaTpq);
    const kId = normLembagaKey(l && l.tpqId);
    const kKor = normLembagaKey(l && l.korcam);
    const kFull = (kKor && kTpq) ? (kKor + ' - ' + kTpq) : '';
    return (kId && statsMap.get(kId))
      || (kFull && statsMap.get(kFull))
      || (kTpq && statsMap.get(kTpq))
      || { total: 0, l: 0, tl: 0, x: 0 };
  }

  function getFilteredLembagaRows() {
    const listAll = Array.isArray(state.lembagaList) ? state.lembagaList : [];
    const q = ($('admin-lembaga-search')?.value || '').trim().toLowerCase();
    const statsMap = lembagaFilterState.hideZero ? buildLembagaPesertaStatsMap() : null;
    return listAll.filter(l => {
      const k = String(l.korcam || '').trim();
      const id = String(l.tpqId || l.namaTpq || '');
      if (lembagaFilterState.korcams.size && !lembagaFilterState.korcams.has(k)) return false;
      if (lembagaFilterState.hiddenIds.has(id)) return false;
      if (statsMap && getLembagaPesertaStats(statsMap, l).total === 0) return false;
      if (!q) return true;
      return k.toLowerCase().includes(q)
        || String(l.namaTpq || '').toLowerCase().includes(q)
        || String(l.kepala || '').toLowerCase().includes(q)
        || String(l.hp || '').toLowerCase().includes(q);
    }).sort((a, b) => {
      const ka = String(a.korcam || '').trim();
      const kb = String(b.korcam || '').trim();
      const cmpK = ka.localeCompare(kb, 'id', { sensitivity: 'base' });
      if (cmpK !== 0) return cmpK;
      return String(a.namaTpq || '').trim().localeCompare(String(b.namaTpq || '').trim(), 'id', { sensitivity: 'base' });
    });
  }

  function updateLembagaFilterBadge() {
    const badge = $('lembaga-filter-badge');
    if (!badge) return;
    const total = lembagaFilterState.korcams.size + lembagaFilterState.hiddenIds.size + (lembagaFilterState.hideZero ? 1 : 0);
    badge.textContent = String(total);
    badge.classList.toggle('hidden', total === 0);
  }

  let lembagaToolbarBound = false;
  function bindLembagaToolbarEvents() {
    if (lembagaToolbarBound) return;
    lembagaToolbarBound = true;
    const openBtn = $('btn-open-lembaga-filter');
    if (openBtn) openBtn.addEventListener('click', openLembagaFilterModal);
    const printBtn = $('btn-print-lembaga');
    if (printBtn) printBtn.addEventListener('click', printAdminLembaga);
  }

  function openLembagaFilterModal() {
    const modal = $('modal-filter-lembaga');
    if (!modal) return;
    const chkZeroInit = $('chk-lemb-hide-zero');
    if (chkZeroInit) chkZeroInit.checked = !!lembagaFilterState.hideZero;
    renderLembagaFilterModalContents();
    modal.classList.remove('hidden');

    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      const closeModal = () => modal.classList.add('hidden');
      $('btn-close-lemb-filter')?.addEventListener('click', closeModal);
      $('btn-apply-lemb-filter')?.addEventListener('click', () => {
        closeModal();
        renderAdminLembaga();
      });
      modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
      $('lemb-filter-search')?.addEventListener('input', renderLembagaFilterModalItems);
      $('btn-lemb-show-all')?.addEventListener('click', () => {
        lembagaFilterState.hiddenIds.clear();
        renderLembagaFilterModalItems();
        renderAdminLembaga();
      });
      $('chk-lemb-hide-zero')?.addEventListener('change', e => {
        lembagaFilterState.hideZero = !!e.target.checked;
        renderLembagaFilterModalItems();
        renderAdminLembaga();
      });
      $('btn-lemb-reset-filter')?.addEventListener('click', () => {
        lembagaFilterState.korcams.clear();
        lembagaFilterState.hiddenIds.clear();
        lembagaFilterState.hideZero = false;
        const cz = $('chk-lemb-hide-zero');
        if (cz) cz.checked = false;
        renderLembagaFilterModalContents();
        renderAdminLembaga();
      });
      ['kepala', 'hp', 'peserta', 'ekspedisi'].forEach(colKey => {
        const chk = $('chk-lemb-col-' + colKey);
        if (!chk) return;
        chk.checked = !!lembagaFilterState.cols[colKey];
        chk.addEventListener('change', () => {
          lembagaFilterState.cols[colKey] = chk.checked;
          renderAdminLembaga();
        });
      });
    }
  }

  function renderLembagaFilterModalContents() {
    const korcamWrap = $('lemb-filter-korcam-list');
    if (korcamWrap) {
      const listAll = Array.isArray(state.lembagaList) ? state.lembagaList : [];
      const korcams = Array.from(new Set(listAll.map(l => String(l.korcam || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));
      korcamWrap.innerHTML = korcams.map(k => {
        const active = lembagaFilterState.korcams.has(k);
        return `<button type="button" class="btn btn-sm ${active ? 'btn-gold' : 'btn-dark'}" data-lf-korcam="${esc(k)}" style="width:auto; padding:5px 10px; font-size:11.5px;">${esc(k)}</button>`;
      }).join('') || '<span style="font-size:12px; color:var(--muted);">Belum ada data Korcam.</span>';
      korcamWrap.querySelectorAll('[data-lf-korcam]').forEach(btn => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.lfKorcam;
          if (lembagaFilterState.korcams.has(k)) lembagaFilterState.korcams.delete(k);
          else lembagaFilterState.korcams.add(k);
          renderLembagaFilterModalContents();
          renderAdminLembaga();
        });
      });
    }
    renderLembagaFilterModalItems();
  }

  function renderLembagaFilterModalItems() {
    const wrap = $('lemb-filter-items');
    if (!wrap) return;
    const listAll = Array.isArray(state.lembagaList) ? state.lembagaList : [];
    const q = ($('lemb-filter-search')?.value || '').trim().toLowerCase();
    const statsMap = buildLembagaPesertaStatsMap();
    const candidates = listAll.filter(l => {
      const k = String(l.korcam || '').trim();
      if (lembagaFilterState.korcams.size && !lembagaFilterState.korcams.has(k)) return false;
      if (lembagaFilterState.hideZero && getLembagaPesertaStats(statsMap, l).total === 0) return false;
      if (!q) return true;
      return k.toLowerCase().includes(q) || String(l.namaTpq || '').toLowerCase().includes(q) || String(l.kepala || '').toLowerCase().includes(q);
    });
    if (!candidates.length) {
      wrap.innerHTML = '<div style="text-align:center; padding:16px; color:var(--muted); font-size:12px;">Tidak ada lembaga yang cocok.</div>';
      return;
    }
    wrap.innerHTML = candidates.map(l => {
      const id = String(l.tpqId || l.namaTpq || '');
      const visible = !lembagaFilterState.hiddenIds.has(id);
      const jml = getLembagaPesertaStats(statsMap, l).total;
      return `<label style="display:flex; align-items:center; gap:9px; padding:7px 8px; border-radius:8px; cursor:pointer; font-size:12.5px;">
        <input type="checkbox" data-lf-id="${esc(id)}" ${visible ? 'checked' : ''} style="width:16px; height:16px; accent-color:var(--gold); flex-shrink:0;">
        <span style="flex:1; min-width:0;">
          <b style="display:block;">${esc(l.namaTpq || id)}</b>
          <span style="font-size:11px; color:var(--muted);">${esc(l.korcam || '-')}${l.kepala ? ' • ' + esc(l.kepala) : ''} • <span style="color:${jml > 0 ? 'var(--gold)' : '#f87171'}; font-weight:700;">${jml} peserta</span></span>
        </span>
      </label>`;
    }).join('');
    wrap.querySelectorAll('input[data-lf-id]').forEach(chk => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.lfId;
        if (chk.checked) lembagaFilterState.hiddenIds.delete(id);
        else lembagaFilterState.hiddenIds.add(id);
        renderAdminLembaga();
      });
    });
  }

  function printAdminLembaga() {
    const rows = getFilteredLembagaRows();
    if (!rows.length) {
      toast('Tidak ada data lembaga untuk dicetak.');
      return;
    }
    const korcamLabel = lembagaFilterState.korcams.size
      ? 'Korcam: ' + Array.from(lembagaFilterState.korcams).join(', ')
      : 'Semua Korcam';
    const dateStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

    const cols = lembagaFilterState.cols;
    const statsMap = buildLembagaPesertaStatsMap();
    let sumJml = 0, sumL = 0, sumTL = 0, sumX = 0;
    const trHtml = rows.map((l, idx) => {
      const st = getLembagaPesertaStats(statsMap, l);
      sumJml += st.total; sumL += st.l; sumTL += st.tl; sumX += st.x;
      return `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="white-space:nowrap;">${esc(l.korcam || '')}</td>
        <td style="white-space:nowrap;"><b>${esc(l.namaTpq || '')}</b></td>
        ${cols.kepala ? `<td>${esc(l.kepala || '')}</td>` : ''}
        ${cols.hp ? `<td style="white-space:nowrap;">${esc(l.hp || '')}</td>` : ''}
        ${cols.peserta ? `<td style="text-align:center; font-weight:700;">${st.total}</td><td style="text-align:center;">${st.l}</td><td style="text-align:center;">${st.tl}</td><td style="text-align:center;">${st.x}</td>` : ''}
        ${cols.ekspedisi ? `<td class="stack-cell"><div class="stack-top"></div><div class="stack-bot"></div></td><td></td><td class="ttd-cell">${idx % 2 === 0 ? (idx + 1) + '.' : ''}</td><td class="ttd-cell">${idx % 2 === 1 ? (idx + 1) + '.' : ''}</td>` : ''}
      </tr>`;
    }).join('');
    const tfootSpan = 3 + (cols.kepala ? 1 : 0) + (cols.hp ? 1 : 0);
    const tfootHtml = cols.peserta ? `<tfoot><tr style="background:#f1f5f9; font-weight:700;">
      <td colspan="${tfootSpan}" style="text-align:right;">JUMLAH</td>
      <td style="text-align:center;">${sumJml}</td>
      <td style="text-align:center;">${sumL}</td>
      <td style="text-align:center;">${sumTL}</td>
      <td style="text-align:center;">${sumX}</td>${cols.ekspedisi ? '<td colspan="4"></td>' : ''}
    </tr></tfoot>` : '';

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Cetak Data Lembaga E-EBTAQ</title>
<style>
  @page { size: 215mm 330mm; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 11px; }
  ${window.EbtaqPrint ? window.EbtaqPrint.headerCss() : ''}
  .meta { display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #222; padding: ${cols.ekspedisi ? '4px 5px' : '5px 6px'}; text-align: left; vertical-align: middle; font-size: ${cols.ekspedisi ? '9.5px' : '11px'}; }
  th { background: #f1f5f9; font-size: ${cols.ekspedisi ? '9px' : '10.5px'}; text-transform: uppercase; text-align: center; vertical-align: middle; }
  .stack-cell { padding: 0 !important; width: 145px; }
  .stack-top { height: 18px; border-bottom: 1px dashed #999; }
  .stack-bot { height: 17px; }
  .ttd-cell { width: 72px; height: 35px; vertical-align: top; font-size: 8.5px; color: #444; }
  tr { page-break-inside: avoid; }
</style>
</head>
<body>
  ${window.EbtaqPrint
    ? window.EbtaqPrint.renderHeader(cols.ekspedisi ? 'ekspedisi' : 'lembaga', { sub: lembagaFilterState.korcams.size ? korcamLabel : undefined })
    : `<div class="ebq-kop"><h1 class="ebq-kop-title">DATA LEMBAGA - TPQ - TKQ</h1><div class="ebq-kop-sub">${esc(korcamLabel)}</div></div>`}
  <div class="meta">
    <span>Total Lembaga: <b>${rows.length}</b></span>
    <span>${esc(korcamLabel)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">No</th>
        <th style="width:1%; white-space:nowrap;">Korcam</th>
        <th style="white-space:nowrap;">Nama TPQ / Lembaga</th>
        ${cols.kepala ? '<th style="width:125px;">Kepala Lembaga</th>' : ''}
        ${cols.hp ? '<th style="width:92px;">HP / WA</th>' : ''}
        ${cols.peserta ? '<th style="width:30px;">Jml</th><th style="width:26px;">L</th><th style="width:26px;">TL</th><th style="width:26px;">X</th>' : ''}
        ${cols.ekspedisi ? '<th style="width:145px;">Penerima / HP-WA</th><th style="width:66px;">Tgl Ambil</th><th colspan="2" style="width:144px;">TTD</th>' : ''}
      </tr>
    </thead>
    <tbody>${trHtml}</tbody>${tfootHtml}
  </table>
  <script>window.onload = function(){ window.print(); };<\/script>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk mencetak.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function renderAdminLembaga() {
    bindLembagaToolbarEvents();
    updateLembagaFilterBadge();
    const body = $('admin-lembaga-body');
    const countEl = $('admin-lembaga-count');
    if (!body) return;
    const cols = lembagaFilterState.cols;
    $('th-lemb-kepala')?.classList.toggle('hidden', !cols.kepala);
    $('th-lemb-hp')?.classList.toggle('hidden', !cols.hp);
    ['jml', 'l', 'tl', 'x'].forEach(k => $('th-lemb-' + k)?.classList.toggle('hidden', !cols.peserta));
    ['penerima', 'tgl-ambil', 'ttd'].forEach(k => $('th-lemb-' + k)?.classList.toggle('hidden', !cols.ekspedisi));
    const colSpan = 4 + (cols.kepala ? 1 : 0) + (cols.hp ? 1 : 0) + (cols.peserta ? 4 : 0) + (cols.ekspedisi ? 4 : 0);

    const rows = getFilteredLembagaRows();
    if (countEl) countEl.textContent = rows.length + ' lembaga';
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="${colSpan}" style="text-align:center; padding:20px; color:var(--muted);">Tidak ada data lembaga yang tampil. Periksa filter atau klik Sinkronkan.</td></tr>`;
      return;
    }
    const statsMap = buildLembagaPesertaStatsMap();
    body.innerHTML = rows.map((l, idx) => {
      const st = getLembagaPesertaStats(statsMap, l);
      return `<tr>
        <td style="text-align:center; font-size:12px; color:var(--gold); font-weight:700; white-space:nowrap;">${idx + 1}</td>
        <td style="font-size:12px;">${esc(l.korcam)}</td>
        <td style="font-weight:700;">${esc(l.namaTpq)}</td>
        ${cols.kepala ? `<td style="font-size:12px;">${esc(l.kepala)}</td>` : ''}
        ${cols.hp ? `<td style="font-size:12px; white-space:nowrap;">${esc(l.hp)}</td>` : ''}
        ${cols.peserta ? `<td style="text-align:center; font-weight:800;">${st.total}</td><td style="text-align:center; font-weight:700; color:#4ade80;">${st.l}</td><td style="text-align:center; font-weight:700; color:#f87171;">${st.tl}</td><td style="text-align:center; font-weight:700; color:var(--muted);">${st.x}</td>` : ''}
        ${cols.ekspedisi ? `<td style="padding:0;"><div style="height:18px; border-bottom:1px dashed var(--border);"></div><div style="height:18px;"></div></td><td></td><td style="min-width:80px; font-size:10.5px; color:var(--muted); vertical-align:top;">${idx % 2 === 0 ? (idx + 1) + '.' : ''}</td><td style="min-width:80px; font-size:10.5px; color:var(--muted); vertical-align:top;">${idx % 2 === 1 ? (idx + 1) + '.' : ''}</td>` : ''}
        <td style="text-align:center;"><button type="button" class="btn btn-dark btn-sm" style="width:auto;" data-edit-lemb="${esc(l.tpqId)}">Edit</button></td>
      </tr>`;
    }).join('');
    body.querySelectorAll('[data-edit-lemb]').forEach(btn => {
      btn.addEventListener('click', () => openEditLembagaModal(btn.dataset.editLemb));
    });
  }

  function openEditLembagaModal(tpqId) {
    const l = (state.lembagaList || []).find(x => x.tpqId === tpqId);
    if (!l) return;
    state.editingTpqId = tpqId;
    $('edit-lemb-id-label').textContent = 'TPQID: ' + l.tpqId;
    $('edit-lemb-korcam').value = l.korcam || '';
    $('edit-lemb-nama').value = l.namaTpq || '';
    $('edit-lemb-kepala').value = l.kepala || '';
    $('edit-lemb-hp').value = l.hp || '';
    $('edit-lemb-alamat').value = l.alamat || '';
    $('edit-lemb-gel').value = l.gel || '';
    $('edit-lemb-shift').value = l.shift || '';
    const lembModal = $('modal-edit-lembaga');
    lembModal.classList.remove('hidden');
    $('btn-close-lembaga').onclick = () => lembModal.classList.add('hidden');
    $('btn-save-lembaga').onclick = saveLembagaEdit;
    lembModal.onclick = e => { if (e.target === lembModal) lembModal.classList.add('hidden'); };
  }

  async function saveLembagaEdit() {
    const tpqId = state.editingTpqId;
    if (!tpqId) return;
    const payload = {
      action: 'saveLembaga',
      tpqId: tpqId,
      korcam: $('edit-lemb-korcam').value.trim(),
      namaTpq: $('edit-lemb-nama').value.trim(),
      kepala: $('edit-lemb-kepala').value.trim(),
      hp: $('edit-lemb-hp').value.trim(),
      alamat: $('edit-lemb-alamat').value.trim(),
      gel: $('edit-lemb-gel').value.trim(),
      shift: $('edit-lemb-shift').value.trim()
    };
    const btn = $('btn-save-lembaga');
    btn.disabled = true;
    toast('Menyimpan data lembaga...');
    try {
      const res = await fetch(DEFAULT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        const idx = (state.lembagaList || []).findIndex(x => x.tpqId === tpqId);
        if (idx >= 0) {
          state.lembagaList[idx] = Object.assign({}, state.lembagaList[idx], payload);
        }
        safeSave();
        $('modal-edit-lembaga').classList.add('hidden');
        renderAdminLembaga();
        toast('Data lembaga tersimpan ke spreadsheet!');
      } else {
        toast('Gagal simpan: ' + ((data && data.error) || 'Respons tidak valid'));
      }
    } catch (e) {
      toast('Gagal terhubung ke Apps Script.');
    } finally {
      btn.disabled = false;
    }
  }

  async function saveActiveWaveSetting() {
    const sel = $('admin-wave-select');
    if (!sel) return;
    const wave = sel.value;
    state.activeWave = wave;
    safeSave();
    toast('Menyimpan gelombang aktif...');
    try {
      const res = await fetch(DEFAULT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'setActiveWave', activeWave: wave })
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        toast('Gelombang aktif disimpan: ' + (wave || 'Semua Gelombang'));
      } else {
        toast('Tersimpan lokal (API: ' + ((data && data.error) || 'gagal') + ')');
      }
    } catch (e) {
      toast('Tersimpan lokal (belum terkirim ke API).');
    }
    renderAdminPengaturan();
  }

  function getKorcamForLembaga(namaLembaga) {
    if (!namaLembaga) return '';
    const key = String(namaLembaga).trim().toLowerCase();
    const found = (state.lembagaList || []).find(l =>
      String(l.namaTpq || '').trim().toLowerCase() === key ||
      String(l.tpqId || '').trim().toLowerCase() === key
    );
    return found ? String(found.korcam || '').trim() : '';
  }

  const pesertaFilterState = {
    korcam: new Set(),
    lembaga: new Set(),
    gel: new Set(),
    shift: new Set(),
    lp: new Set()
  };
  let activeFilterCategory = null;

  const PESERTA_FILTER_DEFS = [
    { key: 'korcam', label: 'Korcam' },
    { key: 'lembaga', label: 'Asal Lembaga' },
    { key: 'gel', label: 'Gelombang' },
    { key: 'shift', label: 'Shift' },
    { key: 'lp', label: 'L/P' }
  ];

  function getPesertaFilterValues(key) {
    const allP = state.participants || [];
    if (key === 'korcam') {
      return Array.from(new Set(
        allP.map(p => getKorcamForLembaga(p.lembaga)).concat((state.lembagaList || []).map(l => l.korcam)).filter(Boolean)
      )).sort();
    }
    if (key === 'lembaga') return Array.from(new Set(allP.map(p => p.lembaga).filter(Boolean))).sort();
    if (key === 'gel') return Array.from(new Set(allP.map(p => p.gelombang).filter(Boolean))).sort();
    if (key === 'shift') return Array.from(new Set(allP.map(p => p.shift).filter(Boolean))).sort();
    if (key === 'lp') return ['Laki-laki', 'Perempuan'];
    return [];
  }

  function matchesSharedPesertaFilter(p) {
    if (pesertaFilterState.korcam.size && !pesertaFilterState.korcam.has(getKorcamForLembaga(p.lembaga))) return false;
    if (pesertaFilterState.lembaga.size && !pesertaFilterState.lembaga.has(p.lembaga)) return false;
    if (pesertaFilterState.gel.size && !pesertaFilterState.gel.has(p.gelombang)) return false;
    if (pesertaFilterState.shift.size && !pesertaFilterState.shift.has(p.shift)) return false;
    if (pesertaFilterState.lp.size && !pesertaFilterState.lp.has(String(p.lp || '').trim())) return false;
    return true;
  }

  function applySharedFilterViews() {
    updatePesertaFilterBadge();
    if ($('admin-peserta-body')) renderAdminPeserta();
    if ($('view-rekap') && !$('view-rekap').classList.contains('hidden')) renderRekap();
  }

  function updatePesertaFilterBadge() {
    const totalActive = PESERTA_FILTER_DEFS.reduce((s, d) => s + pesertaFilterState[d.key].size, 0);
    ['peserta-filter-badge', 'monitor-filter-badge'].forEach(id => {
      const badge = $(id);
      if (!badge) return;
      if (totalActive > 0) {
        badge.textContent = String(totalActive);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    });
  }

  function renderFilterCategoryList() {
    const wrap = $('filter-category-list');
    if (!wrap) return;
    wrap.innerHTML = PESERTA_FILTER_DEFS.map(def => {
      const cnt = pesertaFilterState[def.key].size;
      return `<button type="button" class="filter-cat-row" data-fkey="${def.key}">
        <span>${esc(def.label)}</span>
        <span class="filter-cat-meta">
          ${cnt > 0 ? `<span class="filter-count-badge">${cnt}</span>` : ''}
          <span style="font-size:17px; line-height:1;">›</span>
        </span>
      </button>`;
    }).join('');
    wrap.querySelectorAll('.filter-cat-row').forEach(btn => {
      btn.onclick = () => openFilterSubPanel(btn.dataset.fkey);
    });
  }

  function renderFilterSubOptions() {
    const wrap = $('filter-sub-options');
    if (!wrap || !activeFilterCategory) return;
    const q = ($('filter-sub-search')?.value || '').trim().toLowerCase();
    const values = getPesertaFilterValues(activeFilterCategory)
      .filter(v => !q || String(v).toLowerCase().includes(q));
    const selectedSet = pesertaFilterState[activeFilterCategory];

    if (!values.length) {
      wrap.innerHTML = '<div style="padding:18px 16px; color:var(--muted); font-size:13px;">Tidak ada pilihan cocok.</div>';
      return;
    }

    wrap.innerHTML = values.map(val => {
      const checked = selectedSet.has(val) ? 'checked' : '';
      return `<label class="filter-opt-row">
        <input type="checkbox" value="${esc(val)}" ${checked}>
        <span>${esc(val)}</span>
      </label>`;
    }).join('');

    wrap.querySelectorAll('input[type="checkbox"]').forEach(chk => {
      chk.onchange = () => {
        if (chk.checked) selectedSet.add(chk.value);
        else selectedSet.delete(chk.value);
        applySharedFilterViews();
      };
    });
  }

  function openFilterSubPanel(key) {
    activeFilterCategory = key;
    const def = PESERTA_FILTER_DEFS.find(d => d.key === key);
    if ($('filter-sub-title')) $('filter-sub-title').textContent = def ? def.label : key;
    if ($('filter-sub-search')) $('filter-sub-search').value = '';
    $('filter-drawer-main')?.classList.add('hidden');
    $('filter-drawer-sub')?.classList.remove('hidden');
    renderFilterSubOptions();
  }

  function showFilterMainPanel() {
    activeFilterCategory = null;
    $('filter-drawer-sub')?.classList.add('hidden');
    $('filter-drawer-main')?.classList.remove('hidden');
    renderFilterCategoryList();
  }

  function openPesertaFilterDrawer() {
    $('filter-drawer-backdrop')?.classList.remove('hidden');
    $('filter-drawer')?.classList.remove('hidden');
    showFilterMainPanel();
  }

  function closePesertaFilterDrawer() {
    $('filter-drawer-backdrop')?.classList.add('hidden');
    $('filter-drawer')?.classList.add('hidden');
  }

  function bindPesertaFilterDrawerEvents() {
    const bOpen = $('btn-open-peserta-filter');
    if (bOpen) bOpen.onclick = openPesertaFilterDrawer;
    const bOpenMon = $('btn-open-monitor-filter');
    if (bOpenMon) bOpenMon.onclick = openPesertaFilterDrawer;
    const bClose = $('btn-close-filter-drawer');
    if (bClose) bClose.onclick = closePesertaFilterDrawer;
    const bDone = $('btn-done-peserta-filter');
    if (bDone) bDone.onclick = closePesertaFilterDrawer;
    const backdrop = $('filter-drawer-backdrop');
    if (backdrop) backdrop.onclick = closePesertaFilterDrawer;
    const bBack = $('btn-filter-sub-back');
    if (bBack) bBack.onclick = showFilterMainPanel;
    const bApplySub = $('btn-apply-sub-filter');
    if (bApplySub) bApplySub.onclick = showFilterMainPanel;
    const bSubSearch = $('filter-sub-search');
    if (bSubSearch) bSubSearch.oninput = renderFilterSubOptions;
    const bClearSub = $('btn-clear-sub-filter');
    if (bClearSub) {
      bClearSub.onclick = () => {
        if (activeFilterCategory) {
          pesertaFilterState[activeFilterCategory].clear();
          renderFilterSubOptions();
          applySharedFilterViews();
        }
      };
    }
    const bResetAll = $('btn-reset-peserta-filter');
    if (bResetAll) {
      bResetAll.onclick = () => {
        PESERTA_FILTER_DEFS.forEach(d => pesertaFilterState[d.key].clear());
        renderFilterCategoryList();
        applySharedFilterViews();
      };
    }
  }

  function renderAdminPeserta() {
    const body = $('admin-peserta-body');
    if (!body) return;
    bindPesertaFilterDrawerEvents();
    updatePesertaFilterBadge();

    const q = ($('admin-peserta-search')?.value || '').trim().toLowerCase();
    const list = (state.participants || []).filter(p => {
      if (q && !(
        String(p.noUrut || '').toLowerCase().includes(q) ||
        String(p.nama || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        String(p.lembaga || '').toLowerCase().includes(q)
      )) return false;
      if (pesertaFilterState.korcam.size && !pesertaFilterState.korcam.has(getKorcamForLembaga(p.lembaga))) return false;
      if (pesertaFilterState.lembaga.size && !pesertaFilterState.lembaga.has(p.lembaga)) return false;
      if (pesertaFilterState.gel.size && !pesertaFilterState.gel.has(p.gelombang)) return false;
      if (pesertaFilterState.shift.size && !pesertaFilterState.shift.has(p.shift)) return false;
      if (pesertaFilterState.lp.size && !pesertaFilterState.lp.has(String(p.lp || '').trim())) return false;
      return true;
    });

    const cntBadge = $('admin-peserta-count');
    if (cntBadge) cntBadge.textContent = list.length + ' peserta';

    body.innerHTML = list.map((p, idx) => `<tr>
      <td style="text-align:center; color:var(--muted);">${idx + 1}</td>
      <td style="font-size:12px; color:var(--gold); font-weight:700; white-space:nowrap;">${esc(p.id)}</td>
      <td style="font-weight:700;">${esc(p.nama)}</td>
      <td>${esc(p.lp)}</td>
      <td style="font-size:12px;">${esc(p.lembaga)}</td>
      <td style="font-size:12px; color:var(--muted); white-space:nowrap;">${esc(p.gelombang)} • ${esc(p.shift)}</td>
      <td style="font-size:12px;">${p.beritaAcara ? esc(p.beritaAcara) : '<span style="color:var(--muted);">–</span>'}</td>
      <td style="text-align:center;"><button type="button" class="btn btn-dark btn-sm" data-edit-pes="${esc(p.id)}">Edit</button></td>
    </tr>`).join('') || '<tr><td colspan="8" style="text-align:center; padding:20px; color:var(--muted);">Peserta tidak ditemukan.</td></tr>';

    body.querySelectorAll('[data-edit-pes]').forEach(btn => {
      btn.addEventListener('click', () => openEditPesertaModal(btn.dataset.editPes));
    });
  }

  function openEditPesertaModal(pid) {
    const p = (state.participants || []).find(x => x.id === pid);
    if (!p) return;
    state.editingParticipantId = pid;
    $('edit-pes-id-label').textContent = 'ID Peserta (terkunci): ' + p.id;
    if ($('edit-pes-nourut')) $('edit-pes-nourut').value = p.noUrut || '';
    $('edit-pes-nama').value = p.nama || '';
    $('edit-pes-lp').value = p.lp === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
    $('edit-pes-lembaga').value = p.lembaga || '';
    if ($('edit-pes-tmplahir')) $('edit-pes-tmplahir').value = p.tempatLahir || '';
    if ($('edit-pes-tgllahir')) $('edit-pes-tgllahir').value = p.tanggalLahir || '';
    if ($('edit-pes-bin')) $('edit-pes-bin').value = p.bin || '';
    if ($('edit-pes-binti')) $('edit-pes-binti').value = p.binti || '';
    $('edit-pes-gel').value = p.gelombang || '';
    $('edit-pes-shift').value = p.shift || '';
    $('edit-pes-ba').value = p.beritaAcara || '';
    const pesModal = $('modal-edit-peserta');
    pesModal.classList.remove('hidden');
    $('btn-close-peserta').onclick = () => pesModal.classList.add('hidden');
    $('btn-save-peserta').onclick = savePesertaEdit;
    pesModal.onclick = e => { if (e.target === pesModal) pesModal.classList.add('hidden'); };
  }

  async function savePesertaEdit() {
    const pid = state.editingParticipantId;
    if (!pid) return;
    const payload = {
      action: 'savePeserta',
      id: pid,
      noUrut: $('edit-pes-nourut') ? $('edit-pes-nourut').value.trim() : undefined,
      nama: $('edit-pes-nama').value.trim(),
      lp: $('edit-pes-lp').value,
      lembaga: $('edit-pes-lembaga').value.trim(),
      tempatLahir: $('edit-pes-tmplahir') ? $('edit-pes-tmplahir').value.trim() : undefined,
      tanggalLahir: $('edit-pes-tgllahir') ? $('edit-pes-tgllahir').value.trim() : undefined,
      bin: $('edit-pes-bin') ? $('edit-pes-bin').value.trim() : undefined,
      binti: $('edit-pes-binti') ? $('edit-pes-binti').value.trim() : undefined,
      gelombang: $('edit-pes-gel').value.trim(),
      shift: $('edit-pes-shift').value.trim(),
      beritaAcara: $('edit-pes-ba').value.trim()
    };
    const btn = $('btn-save-peserta');
    btn.disabled = true;
    toast('Menyimpan identitas peserta...');
    try {
      const res = await fetch(DEFAULT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        const idx = (state.participants || []).findIndex(x => x.id === pid);
        if (idx >= 0) {
          state.participants[idx] = Object.assign({}, state.participants[idx], payload);
        }
        safeSave();
        $('modal-edit-peserta').classList.add('hidden');
        renderAdminPeserta();
        if (state.currentView === 'admin-sedang-ujian') renderAdminSedangUjian();
        toast('Identitas peserta tersimpan ke spreadsheet!');
      } else {
        toast('Gagal simpan: ' + ((data && data.error) || 'Respons tidak valid'));
      }
    } catch (e) {
      toast('Gagal terhubung ke Apps Script.');
    } finally {
      btn.disabled = false;
    }
  }

  function renderAdminPengaturan() {
    const el = $('admin-settings-summary');
    if (el) {
      el.innerHTML = `Sumber API: <b>Terkunci (Spreadsheet Salinan)</b><br>`
        + `Gelombang aktif saat ini: <b>${esc(state.activeWave || 'Semua Gelombang')}</b><br>`
        + `Keamanan Login: <b>Verifikasi Server + QR Token</b><br>Peserta: <b>${state.participants.length}</b> • Lembaga: <b>${(state.lembagaList || []).length}</b><br>`
        + `Antrean sinkronisasi tertunda: <b>${state.pendingQueue.length}</b>`;
    }
    const themeSel = $('admin-theme-select');
    if (themeSel && typeof getCurrentTheme === 'function') themeSel.value = getCurrentTheme();
    const waveSel = $('admin-wave-select');
    if (waveSel) {
      const waves = new Set(['Gelombang 1', 'Gelombang 2', 'Gelombang 3']);
      (state.participants || []).forEach(p => { if (p.gelombang) waves.add(p.gelombang); });
      (state.lembagaList || []).forEach(l => { if (l.gel) waves.add(l.gel); });
      const list = Array.from(waves).sort();
      waveSel.innerHTML = '<option value="">Semua Gelombang</option>' +
        list.map(w => `<option value="${esc(w)}" ${state.activeWave === w ? 'selected' : ''}>${esc(w)}</option>`).join('');
    }
  }


  // ==================== ADMIN: AKUN & QR LOGIN PENGUJI ====================
  const revealedTokens = {};

  function generateRandomToken(prefix) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const tag = String(prefix || 'USR').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'USR';
    let rand = '';
    for (let i = 0; i < 10; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
    return 'EBQ-' + tag + '-' + rand;
  }

  let adminUsersLoadedOnce = false;

  async function fetchAdminUsers() {
    const body = $('admin-akun-body');
    if (body) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--muted);">Memuat daftar akun dari USER MANAGER...</td></tr>';
    }
    const apiUrl = (state && state.apiUrl) ? state.apiUrl : DEFAULT_API_URL;
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'listUsers',
          requester: state.session ? state.session.user : ''
        })
      });
      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        if (body) {
          body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--danger);">'
            + 'Respons Apps Script bukan JSON (HTTP ' + res.status + '). Pastikan akses Web App diset <b>Anyone</b> &amp; sudah <b>Deploy New version</b>.'
            + '<div style="margin-top:8px;"><button type="button" class="btn btn-dark btn-sm" id="btn-retry-akun">Coba Lagi</button></div>'
            + '</td></tr>';
          const btnR = $('btn-retry-akun');
          if (btnR) btnR.onclick = fetchAdminUsers;
        }
        return;
      }
      if (data && (data.ok || data.success) && Array.isArray(data.users)) {
        adminUsersLoadedOnce = true;
        state.adminUsers = data.users;
        renderAdminAkun();
      } else {
        if (body) {
          body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--danger);">Gagal memuat akun: '
            + esc((data && data.error) || 'Periksa deployment api-penguji.gs')
            + '<div style="margin-top:8px;"><button type="button" class="btn btn-dark btn-sm" id="btn-retry-akun">Coba Lagi</button></div>'
            + '</td></tr>';
          const btnR = $('btn-retry-akun');
          if (btnR) btnR.onclick = fetchAdminUsers;
        }
      }
    } catch (e) {
      if (body) {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--danger);">'
          + 'Gagal terhubung ke Apps Script: ' + esc((e && e.message) || 'Cek koneksi / URL /exec')
          + '<div style="margin-top:8px;"><button type="button" class="btn btn-dark btn-sm" id="btn-retry-akun">Coba Lagi</button></div>'
          + '</td></tr>';
        const btnR = $('btn-retry-akun');
        if (btnR) btnR.onclick = fetchAdminUsers;
      }
    }
  }

  function renderAdminAkun() {
    const body = $('admin-akun-body');
    if (!body) return;
    const list = Array.isArray(state.adminUsers) ? state.adminUsers : [];
    if (!list.length && !adminUsersLoadedOnce) {
      fetchAdminUsers();
      return;
    }
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--muted);">Belum ada akun di sheet USER MANAGER.</td></tr>';
      return;
    }
    body.innerHTML = list.map(u => {
      const show = !!revealedTokens[u.user];
      const passDisplay = show ? esc(u.pass || '(kosong)') : '••••••••••';
      return `<tr>
        <td style="font-weight:800; color:var(--gold); white-space:nowrap;">${esc(u.user)}</td>
        <td>${esc(u.nama)}</td>
        <td style="font-size:12px;">${esc(u.level)}</td>
        <td style="font-family:monospace; font-size:12px; white-space:nowrap;">
          <span>${passDisplay}</span>
          <button type="button" class="btn btn-dark btn-sm" style="margin-left:6px; padding:3px 7px; font-size:10.5px;" data-toggle-pass="${esc(u.user)}">${show ? 'Tutup' : 'Lihat'}</button>
        </td>
        <td style="text-align:center; white-space:nowrap;">
          <button type="button" class="btn btn-gold btn-sm" style="padding:4px 9px; font-size:11px; margin-right:4px;" data-show-qr="${esc(u.user)}">QR</button>
          <button type="button" class="btn btn-dark btn-sm" style="padding:4px 9px; font-size:11px;" data-edit-akun="${esc(u.user)}">Edit</button>
        </td>
      </tr>`;
    }).join('');

    body.querySelectorAll('[data-toggle-pass]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.togglePass;
        revealedTokens[key] = !revealedTokens[key];
        renderAdminAkun();
      });
    });
    body.querySelectorAll('[data-show-qr]').forEach(btn => {
      btn.addEventListener('click', () => openShowQrModal(btn.dataset.showQr));
    });
    body.querySelectorAll('[data-edit-akun]').forEach(btn => {
      btn.addEventListener('click', () => openEditAkunModal(btn.dataset.editAkun));
    });
  }

  function openShowQrModal(username) {
    const u = (state.adminUsers || []).find(x => x.user === username);
    if (!u) return;
    if (!u.pass) {
      toast('Akun ini belum memiliki sandi/token. Klik Edit lalu Acak Token dulu.');
      return;
    }
    $('show-qr-title').textContent = 'QR Login: ' + u.user;
    $('show-qr-sub').textContent = (u.nama || u.user) + ' (' + u.level + ') • Scan dari tombol Scan QR Login';
    $('show-qr-token').textContent = u.pass;
    const box = $('show-qr-box');
    box.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
      new QRCode(box, {
        text: u.pass,
        width: 220,
        height: 220,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      const img = document.createElement('img');
      img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=4&data=' + encodeURIComponent(u.pass);
      img.alt = 'QR Login ' + u.user;
      img.width = 220;
      img.height = 220;
      img.style.display = 'block';
      box.appendChild(img);
    }
    const qrModal = $('modal-show-qr');
    qrModal.classList.remove('hidden');
    $('btn-close-show-qr').onclick = () => qrModal.classList.add('hidden');
    qrModal.onclick = e => { if (e.target === qrModal) qrModal.classList.add('hidden'); };
  }

  function openEditAkunModal(username) {
    const u = (state.adminUsers || []).find(x => x.user === username);
    if (!u) return;
    state.editingUsername = username;
    $('edit-akun-user-label').textContent = 'Username (terkunci): ' + u.user;
    $('edit-akun-nama').value = u.nama || '';
    $('edit-akun-level').value = u.level || '';
    $('edit-akun-pass').value = u.pass || '';
    const akunModal = $('modal-edit-akun');
    akunModal.classList.remove('hidden');
    $('btn-close-akun').onclick = () => akunModal.classList.add('hidden');
    $('btn-gen-token').onclick = () => { $('edit-akun-pass').value = generateRandomToken(username); };
    $('btn-save-akun').onclick = saveAkunEdit;
    akunModal.onclick = e => { if (e.target === akunModal) akunModal.classList.add('hidden'); };
  }

  async function saveAkunEdit() {
    const uname = state.editingUsername;
    if (!uname) return;
    const payload = {
      action: 'saveUser',
      requester: state.session ? state.session.user : '',
      user: uname,
      nama: $('edit-akun-nama').value.trim(),
      level: $('edit-akun-level').value.trim(),
      pass: $('edit-akun-pass').value.trim()
    };
    if (!payload.pass) {
      toast('Kata sandi / token tidak boleh kosong.');
      return;
    }
    const btn = $('btn-save-akun');
    btn.disabled = true;
    toast('Menyimpan akun ke USER MANAGER...');
    try {
      const res = await fetch(DEFAULT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        const idx = (state.adminUsers || []).findIndex(x => x.user === uname);
        if (idx >= 0) state.adminUsers[idx] = { user: uname, nama: payload.nama, level: payload.level, pass: payload.pass };
        $('modal-edit-akun').classList.add('hidden');
        renderAdminAkun();
        toast('Akun ' + uname + ' berhasil diperbarui!');
      } else {
        toast('Gagal simpan: ' + ((data && data.error) || 'Respons tidak valid'));
      }
    } catch (e) {
      toast('Gagal terhubung ke Apps Script.');
    } finally {
      btn.disabled = false;
    }
  }

  // ==================== AUTO-REFRESH MONITORING ADMIN ====================
  let monitorPollTimer = null;
  function startMonitorPolling() {
    stopMonitorPolling();
    monitorPollTimer = setInterval(() => {
      if (state.session && state.session.level === 'ADMIN' && state.currentView === 'rekap' && !document.hidden) {
        if (typeof syncFromApi === 'function') syncFromApi(true);
      }
    }, 20000);
  }
  function stopMonitorPolling() {
    if (monitorPollTimer) {
      clearInterval(monitorPollTimer);
      monitorPollTimer = null;
    }
  }


  // ==================== ADMIN: SUNTIK NILAI MASSAL (NUMPAD SPEED) ====================
  const suntikState = {
    mapel: '',
    mode: 'boost',
    selected: null,
    queue: [],
    bound: false
  };

  function konversiNilaiSuntik(raw) {
    const num = parseFloat(String(raw || '').replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    if (num >= 1 && num <= 3) return 4;
    if (num > 10) return Number((num / 10).toFixed(2));
    return Number(num.toFixed(2));
  }

  function renderAdminSuntik() {
    bindSuntikEvents();
    const dash = $('suntik-dashboard');
    const wrap = $('suntik-form-wrap');
    if (!dash || !wrap) return;

    const grid = $('suntik-grid-mapel');
    if (grid) {
      grid.innerHTML = SUBJECT_NAMES.map(m => `
        <button type="button" class="admin-menu-card" data-suntik-mapel="${esc(m)}" style="text-align:center; padding:16px 12px; display:flex; flex-direction:column; align-items:center; gap:8px;">
          <div class="admin-menu-icon" style="margin:0; font-weight:800; font-size:17px;">${esc(m.charAt(0))}</div>
          <div class="admin-menu-title" style="font-size:13.5px; margin:0;">${esc(m)}</div>
        </button>
      `).join('');
      grid.querySelectorAll('[data-suntik-mapel]').forEach(btn => {
        btn.onclick = () => openSuntikMapel(btn.dataset.suntikMapel);
      });
    }

    if (!suntikState.keepSession && suntikState.queue.length === 0) {
      suntikState.mapel = '';
    }
    suntikState.keepSession = false;

    if (suntikState.mapel) {
      dash.classList.add('hidden');
      wrap.classList.remove('hidden');
      $('suntik-badge-mapel').textContent = suntikState.mapel;
      renderSuntikQueue();
    } else {
      dash.classList.remove('hidden');
      wrap.classList.add('hidden');
    }
  }

  function openSuntikMapel(mapel) {
    suntikState.mapel = mapel;
    $('suntik-dashboard')?.classList.add('hidden');
    $('suntik-form-wrap')?.classList.remove('hidden');
    if ($('suntik-badge-mapel')) $('suntik-badge-mapel').textContent = mapel;
    setSuntikMode(suntikState.mode || 'boost');
  }

  function setSuntikMode(mode) {
    suntikState.mode = mode;
    const tBoost = $('suntik-tab-boost');
    const tSingle = $('suntik-tab-single');
    const btnSingle = $('btn-suntik-single');
    const colQ = $('suntik-col-queue');

    if (tBoost) tBoost.className = 'btn btn-sm ' + (mode === 'boost' ? 'btn-gold' : 'btn-dark');
    if (tSingle) tSingle.className = 'btn btn-sm ' + (mode === 'single' ? 'btn-gold' : 'btn-dark');
    if (colQ) colQ.classList.toggle('hidden', mode !== 'boost');
    if (btnSingle) btnSingle.classList.toggle('hidden', mode !== 'single');

    resetSuntikInput();
    renderSuntikQueue();
    $('suntik-input-id')?.focus();
  }

  function resetSuntikInput() {
    suntikState.selected = null;
    if ($('suntik-input-id')) $('suntik-input-id').value = '';
    if ($('suntik-input-nilai')) $('suntik-input-nilai').value = '';
    $('suntik-feedback-box')?.classList.add('hidden');
    if ($('suntik-konversi-preview')) {
      $('suntik-konversi-preview').textContent = 'Aturan otomatis: 1–3 → 4 • > 10 → dibagi 10 • lainnya tetap.';
    }
  }

  function handleSuntikIdEnter() {
    const raw = ($('suntik-input-id')?.value || '').trim();
    if (!raw) return;
    const q = raw.toLowerCase();
    const list = state.participants || [];

    // 1. Cocokkan tepat No. Urut BIO
    let match = list.find(p => String(p.noUrut || '').trim() === raw);
    // 2. Cocokkan tepat ID Peserta
    if (!match) match = list.find(p => String(p.id || '').trim().toLowerCase() === q);
    // 3. Cocokkan akhiran ID Peserta unik
    if (!match) {
      const ends = list.filter(p => String(p.id || '').trim().toLowerCase().endsWith(q));
      if (ends.length === 1) match = ends[0];
      else if (ends.length > 1) {
        toast('Ambigu: ada ' + ends.length + ' peserta dengan akhiran "' + raw + '". Ketik lebih spesifik.');
        return;
      }
    }

    if (!match) {
      suntikState.selected = null;
      $('suntik-feedback-box')?.classList.add('hidden');
      toast('Peserta "' + raw + '" tidak ditemukan.');
      return;
    }

    suntikState.selected = match;
    if ($('suntik-feedback-nama')) {
      $('suntik-feedback-nama').textContent = (match.noUrut ? '[No.' + match.noUrut + '] ' : '') + match.nama;
    }
    if ($('suntik-feedback-meta')) {
      $('suntik-feedback-meta').textContent = match.id + ' • ' + (match.lembaga || '-') + ' • ' + (match.gelombang || '');
    }
    $('suntik-feedback-box')?.classList.remove('hidden');
    $('suntik-input-nilai')?.focus();
  }

  function handleSuntikNilaiEnter() {
    const rawNilai = ($('suntik-input-nilai')?.value || '').trim();
    if (!rawNilai) return;
    if (!suntikState.selected) {
      toast('Cari dan pilih peserta dulu (tekan Enter di kolom ID).');
      $('suntik-input-id')?.focus();
      return;
    }
    const konv = konversiNilaiSuntik(rawNilai);
    if (konv === null) {
      toast('Nilai tidak valid.');
      return;
    }

    if (suntikState.mode === 'boost') {
      const p = suntikState.selected;
      suntikState.queue = suntikState.queue.filter(item => item.id !== p.id);
      suntikState.queue.push({
        noUrut: p.noUrut || '',
        id: p.id,
        nama: p.nama,
        nilaiMentah: rawNilai,
        nilaiKonversi: konv
      });
      renderSuntikQueue();
      resetSuntikInput();
      $('suntik-input-id')?.focus();
    } else {
      submitSuntikSingle();
    }
  }

  function renderSuntikQueue() {
    const tbody = $('suntik-queue-body');
    const cnt = $('suntik-queue-count');
    const btn = $('btn-suntik-boost');
    if (cnt) cnt.textContent = String(suntikState.queue.length);
    if (!tbody) return;

    if (!suntikState.queue.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--muted); font-size:12px;">Belum ada antrean. Ketik No. Urut / ID → Enter → Nilai → Enter.</td></tr>';
      if (btn) btn.disabled = true;
      return;
    }

    const qLen = suntikState.queue.length;
    tbody.innerHTML = suntikState.queue.slice().reverse().map((item, revIdx) => {
      const realIdx = qLen - 1 - revIdx;
      return `
      <tr>
        <td style="text-align:center; color:var(--muted); font-variant-numeric:tabular-nums;">${esc(item.noUrut || '–')}</td>
        <td style="font-size:11.5px; color:var(--gold); font-weight:700;">${esc(item.id)}</td>
        <td style="font-weight:600; max-width:160px; overflow:hidden; text-overflow:ellipsis;">${esc(item.nama)}</td>
        <td style="text-align:center;">${esc(item.nilaiMentah)}</td>
        <td style="text-align:center; color:#4ade80; font-weight:800;">${Number(item.nilaiKonversi).toFixed(2)}</td>
        <td style="text-align:center;">
          <button type="button" class="btn btn-danger btn-sm" style="width:auto; padding:4px 8px;" data-suntik-del="${realIdx}">✕</button>
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-suntik-del]').forEach(b => {
      b.onclick = () => {
        suntikState.queue.splice(Number(b.dataset.suntikDel), 1);
        renderSuntikQueue();
      };
    });
    if (btn) btn.disabled = false;
  }

  async function sendOneSuntikGrade(mapel, item) {
    const payload = {
      action: 'saveGrade',
      subject: mapel,
      id: item.id,
      nama: item.nama,
      scores: {},
      total: Number(item.nilaiKonversi),
      status: 'FREE',
      isDirect: true,
      penilai: (state.session && state.session.user) || 'ADMIN',
      updatedAt: new Date().toISOString()
    };
    const res = await fetch(state.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data || !(data.ok || data.success)) {
      throw new Error((data && data.error) || 'Gagal menyimpan');
    }
    setGradeLocal(mapel, item.id, payload);
  }

  async function submitSuntikSingle() {
    const rawNilai = ($('suntik-input-nilai')?.value || '').trim();
    if (!suntikState.selected || !rawNilai) {
      toast('Lengkapi peserta dan nilai terlebih dahulu.');
      return;
    }
    const konv = konversiNilaiSuntik(rawNilai);
    if (konv === null) {
      toast('Nilai tidak valid.');
      return;
    }
    if (!confirm('PERINGATAN!\nSimpan nilai ' + konv.toFixed(2) + ' untuk ' + suntikState.selected.nama + ' ke mata uji:\n\n>>> ' + String(suntikState.mapel || '').toUpperCase() + ' <<<\n\nKolom TOTAL & STATUS (FREE) akan tertimpa jika sudah ada nilai. Lanjutkan?')) {
      return;
    }
    const btn = $('btn-suntik-single');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
    try {
      await sendOneSuntikGrade(suntikState.mapel, {
        id: suntikState.selected.id,
        nama: suntikState.selected.nama,
        nilaiKonversi: konv
      });
      toast('Berhasil: ' + suntikState.selected.nama + ' (' + konv.toFixed(2) + ' • FREE)');
      resetSuntikInput();
      $('suntik-input-id')?.focus();
    } catch (err) {
      toast('Gagal: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Simpan Nilai Tunggal (FREE)'; }
    }
  }

  function showSuntikDoneModal(okCount, failCount, mapel) {
    const modal = $('modal-suntik-done');
    const msgEl = $('suntik-done-msg');
    if (!modal) {
      $('suntik-input-id')?.focus();
      return;
    }
    if (msgEl) {
      msgEl.innerHTML = failCount === 0
        ? `<b>${okCount} nilai</b> berhasil disuntikkan ke mata uji <b style="color:var(--gold);">${esc(mapel)}</b>.<br>Lanjutkan input di mapel yang sama atau selesai &amp; pilih mapel lain?`
        : `<b>${okCount} nilai</b> tersimpan ke <b style="color:var(--gold);">${esc(mapel)}</b>, <b style="color:#f87171;">${failCount} gagal</b> (masih di antrean).<br>Lanjutkan di mapel ini atau kembali ke menu pilih mapel?`;
    }
    const btnCont = $('btn-suntik-done-continue');
    const btnFin = $('btn-suntik-done-finish');
    if (btnCont) btnCont.textContent = 'Lanjut (' + mapel + ')';
    modal.classList.remove('hidden');

    if (btnCont) btnCont.onclick = () => {
      modal.classList.add('hidden');
      suntikState.keepSession = true;
      $('suntik-input-id')?.focus();
    };
    if (btnFin) btnFin.onclick = () => {
      modal.classList.add('hidden');
      suntikState.keepSession = false;
      suntikState.mapel = '';
      renderAdminSuntik();
    };
  }

  async function submitSuntikBoost() {
    if (!suntikState.queue.length) return;
    const mapelAktif = suntikState.mapel;
    const totalPreview = suntikState.queue.length;
    if (!confirm('PERINGATAN!\nAnda akan menyuntikkan ' + totalPreview + ' nilai ke mata uji:\n\n>>> ' + String(mapelAktif || '').toUpperCase() + ' <<<\n\nKolom TOTAL & STATUS (FREE) peserta yang sudah ada akan TERTIMPA.\nPastikan mata uji sudah benar. Lanjutkan?')) {
      return;
    }
    const btn = $('btn-suntik-boost');
    const items = suntikState.queue.slice();
    const total = items.length;
    let okCount = 0;
    const failed = [];

    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan ' + total + ' nilai...'; }
    const penilaiNow = (state.session && state.session.user) || 'ADMIN';
    const nowIso = new Date().toISOString();
    const batchItems = items.map(item => ({
      id: item.id,
      nama: item.nama,
      scores: {},
      total: Number(item.nilaiKonversi),
      status: 'FREE',
      isDirect: true,
      penilai: penilaiNow,
      updatedAt: nowIso
    }));

    // Simpan ke memori lokal dulu agar tidak hilang jika koneksi putus
    batchItems.forEach(bi => {
      setGradeLocal(mapelAktif, bi.id, Object.assign({ action: 'saveGrade', subject: mapelAktif }, bi));
    });

    let batchDone = false;
    let shouldFallback = false;
    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'batchSaveGrade',
          subject: mapelAktif,
          items: batchItems
        })
      });
      const data = await res.json();
      if (data && (data.ok || data.success)) {
        okCount = data.savedCount || items.length;
        batchDone = true;
      } else {
        const errMsg = String((data && data.error) || '').toLowerCase();
        if (errMsg.includes('tidak dikenal') || errMsg.includes('unknown') || errMsg.includes('action')) {
          shouldFallback = true;
        }
      }
    } catch (err) {
      // Koneksi terputus / offline: masukkan seluruh item ke pendingQueue agar otomatis terkirim saat online
      batchItems.forEach(bi => {
        if (typeof enqueueOffline === 'function') {
          enqueueOffline(Object.assign({ action: 'saveGrade', subject: mapelAktif }, bi));
        }
      });
      suntikState.queue = [];
      renderSuntikQueue();
      if (btn) { btn.textContent = '⚡ Suntik Semua Massal'; btn.disabled = true; }
      toast('Offline! ' + items.length + ' nilai tersimpan lokal & akan otomatis dikirim saat online.');
      showSuntikDoneModal(items.length, 0, mapelAktif);
      return;
    }

    if (!batchDone && shouldFallback) {
      for (let i = 0; i < items.length; i++) {
        if (btn) btn.textContent = 'Menyimpan ' + (i + 1) + '/' + total + '...';
        try {
          await sendOneSuntikGrade(mapelAktif, items[i]);
          okCount++;
        } catch (err) {
          failed.push(items[i]);
        }
      }
    } else if (!batchDone) {
      items.forEach(it => failed.push(it));
    }

    suntikState.queue = failed;
    renderSuntikQueue();
    if (btn) { btn.textContent = '⚡ Suntik Semua Massal'; btn.disabled = failed.length === 0; }

    if (failed.length === 0) {
      toast('Boost berhasil: ' + okCount + ' nilai ' + mapelAktif + ' tersimpan (FREE).');
    } else {
      toast(okCount + ' tersimpan, ' + failed.length + ' gagal (masih di antrean).');
    }
    showSuntikDoneModal(okCount, failed.length, mapelAktif);
  }

  function bindSuntikEvents() {
    if (suntikState.bound) return;
    suntikState.bound = true;

    const bBack = $('btn-suntik-back');
    if (bBack) bBack.onclick = () => {
      suntikState.mapel = '';
      $('suntik-form-wrap')?.classList.add('hidden');
      $('suntik-dashboard')?.classList.remove('hidden');
    };
    const tBoost = $('suntik-tab-boost');
    if (tBoost) tBoost.onclick = () => setSuntikMode('boost');
    const tSingle = $('suntik-tab-single');
    if (tSingle) tSingle.onclick = () => setSuntikMode('single');
    const inpId = $('suntik-input-id');
    if (inpId) inpId.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); handleSuntikIdEnter(); }
    });
    const inpNilai = $('suntik-input-nilai');
    if (inpNilai) {
      inpNilai.addEventListener('input', () => {
        const prev = $('suntik-konversi-preview');
        if (!prev) return;
        const v = inpNilai.value.trim();
        if (!v) {
          prev.textContent = 'Aturan otomatis: 1–3 → 4 • > 10 → dibagi 10 • lainnya tetap.';
          return;
        }
        const k = konversiNilaiSuntik(v);
        prev.textContent = k !== null ? ('Nilai yang akan disimpan: ' + k.toFixed(2) + ' (FREE)') : 'Nilai tidak valid';
      });
      inpNilai.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); handleSuntikNilaiEnter(); }
      });
    }
    const bSingle = $('btn-suntik-single');
    if (bSingle) bSingle.onclick = submitSuntikSingle;
    const bBoost = $('btn-suntik-boost');
    if (bBoost) bBoost.onclick = submitSuntikBoost;
    const bClear = $('btn-suntik-clear');
    if (bClear) bClear.onclick = () => { suntikState.queue = []; renderSuntikQueue(); };
  }
