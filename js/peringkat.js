/* E-EBTAQ Penguji - Modul Peringkat & Ulasan (Admin) */
'use strict';

(function () {
  // Urutan tie-breaker sesuai aturan resmi E-EBTAQ
  const RANK_TIE_ORDER = ['Fashohah', 'Tartil', 'Gharib', 'Tajwid', 'SSP', 'DDH', 'Sholat', 'Wudhu'];
  const SHORT_MAP = {
    Fashohah: 'FSH',
    Tartil: 'TRL',
    Gharib: 'GRB',
    Tajwid: 'TJW',
    SSP: 'SSP',
    DDH: 'DDH',
    Sholat: 'SLT',
    Wudhu: 'WDL'
  };
  const PASS_MIN = 6.0;

  const prState = {
    tab: 'all',          // 'all' | 'korcam' | 'lembaga' | 'best-lembaga'
    wave: 'ALL',
    statusMode: 'L',     // 'L' | 'NON_X'
    topN: 3,             // 3 | 5 | 10 | 0 (semua)
    minPeserta: 1,       // untuk Lembaga Terbaik
    korcamFilter: 'ALL',
    lembagaFilter: 'ALL',
    search: ''
  };

  let prBound = false;

  const r4 = n => Math.round((Number(n) || 0) * 10000) / 10000;
  const prNorm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

  function extractKorcamAndTpq(rawLembaga) {
    const raw = String(rawLembaga || '').trim();
    if (!raw) return { korcam: 'Tanpa Korcam', tpq: 'Tanpa Lembaga', label: 'Tanpa Lembaga' };

    // Cek kecocokan di state.lembagaList dulu agar nama Korcam & TPQ akurat
    const list = Array.isArray(state.lembagaList) ? state.lembagaList : [];
    const kRaw = prNorm(raw);
    const match = list.find(l => {
      const kKor = prNorm(l.korcam);
      const kTpq = prNorm(l.namaTpq);
      const kFull = (kKor && kTpq) ? (kKor + ' - ' + kTpq) : '';
      return (kFull && kFull === kRaw) || (kTpq && kTpq === kRaw) || (l.tpqId && prNorm(l.tpqId) === kRaw);
    });
    if (match) {
      const kor = String(match.korcam || '').trim() || 'Tanpa Korcam';
      const tpq = String(match.namaTpq || '').trim() || raw;
      return { korcam: kor, tpq: tpq, label: kor + ' - ' + tpq };
    }

    if (raw.includes(' - ')) {
      const idx = raw.indexOf(' - ');
      const kor = raw.slice(0, idx).trim() || 'Tanpa Korcam';
      const tpq = raw.slice(idx + 3).trim() || raw;
      return { korcam: kor, tpq: tpq, label: kor + ' - ' + tpq };
    }
    return { korcam: 'Lainnya', tpq: raw, label: raw };
  }

  function buildStudentRecords() {
    const out = [];
    const participants = Array.isArray(state.participants) ? state.participants : [];
    participants.forEach(p => {
      if (!p || !p.id) return;
      const gel = String(p.gelombang || '').trim();
      if (prState.wave !== 'ALL' && gel.toLowerCase() !== prState.wave.toLowerCase()) return;

      const scores = {};
      let sum = 0;
      let count = 0;
      let minScore = 999;
      let allFree = true;

      RANK_TIE_ORDER.forEach(subj => {
        const g = (typeof getGrade === 'function') ? getGrade(subj, String(p.id)) : null;
        if (g && g.total !== '' && g.total !== undefined && !isNaN(Number(g.total))) {
          const val = Number(g.total);
          scores[subj] = val;
          sum += val;
          count++;
          if (val < minScore) minScore = val;
          if (g.status !== 'FREE') allFree = false;
        } else {
          scores[subj] = 0;
          allFree = false;
        }
      });

      const status = (count === 0 || sum === 0)
        ? 'X'
        : ((allFree && count === RANK_TIE_ORDER.length && minScore >= PASS_MIN) ? 'L' : 'TL');

      const info = extractKorcamAndTpq(p.lembaga);
      out.push({
        id: String(p.id),
        noUrut: p.noUrut || '',
        nama: String(p.nama || p.id),
        gelombang: gel,
        shift: String(p.shift || '').trim(),
        korcam: info.korcam,
        tpq: info.tpq,
        lembagaLabel: info.label,
        scores,
        total: sum,
        avg: sum / RANK_TIE_ORDER.length,
        count,
        status
      });
    });
    return out;
  }

  function compareStudentRank(a, b) {
    const dt = r4(b.total) - r4(a.total);
    if (dt !== 0) return dt;
    for (let i = 0; i < RANK_TIE_ORDER.length; i++) {
      const s = RANK_TIE_ORDER[i];
      const ds = r4(b.scores[s]) - r4(a.scores[s]);
      if (ds !== 0) return ds;
    }
    return 0;
  }

  function findDeciderSubject(a, b) {
    if (r4(a.total) !== r4(b.total)) return null;
    for (let i = 0; i < RANK_TIE_ORDER.length; i++) {
      const s = RANK_TIE_ORDER[i];
      if (r4(a.scores[s]) !== r4(b.scores[s])) return s;
    }
    return 'TIED';
  }

  function rankStudents(list) {
    const sorted = list.slice().sort((a, b) => {
      const c = compareStudentRank(a, b);
      if (c !== 0) return c;
      return String(a.nama).localeCompare(String(b.nama), 'id', { sensitivity: 'base' });
    });

    const ranked = [];
    for (let idx = 0; idx < sorted.length; idx++) {
      const item = sorted[idx];
      let rank = idx + 1;
      if (idx > 0 && compareStudentRank(sorted[idx - 1], item) === 0) {
        rank = ranked[idx - 1].rank;
      }
      ranked.push(Object.assign({}, item, { rank, isTied: false, tieNote: '' }));
    }

    // Tandai juara kembar dan catatan pemecah seri
    const rankCounts = {};
    ranked.forEach(r => { rankCounts[r.rank] = (rankCounts[r.rank] || 0) + 1; });
    for (let i = 0; i < ranked.length; i++) {
      if (rankCounts[ranked[i].rank] > 1) {
        ranked[i].isTied = true;
        ranked[i].tieNote = 'Kembar';
      } else if (i > 0 && r4(ranked[i - 1].total) === r4(ranked[i].total)) {
        const dec = findDeciderSubject(ranked[i - 1], ranked[i]);
        if (dec && dec !== 'TIED') {
          ranked[i - 1].tieNote = ranked[i - 1].tieNote || ('↑ ' + SHORT_MAP[dec]);
          ranked[i].tieNote = '↓ ' + SHORT_MAP[dec];
        }
      }
    }
    return ranked;
  }

  function buildBestLembaga(allStudents) {
    const map = new Map();
    allStudents.forEach(s => {
      const key = prNorm(s.lembagaLabel);
      if (!map.has(key)) {
        map.set(key, {
          label: s.lembagaLabel,
          korcam: s.korcam,
          tpq: s.tpq,
          totalPeserta: 0,
          l: 0,
          tl: 0,
          x: 0,
          sumNonX: 0,
          sumFshNonX: 0,
          sumTrlNonX: 0,
          cntNonX: 0
        });
      }
      const b = map.get(key);
      b.totalPeserta++;
      if (s.status === 'L') b.l++;
      else if (s.status === 'TL') b.tl++;
      else b.x++;

      const include = (prState.statusMode === 'L') ? (s.status === 'L') : (s.status !== 'X');
      if (include) {
        b.sumNonX += s.total;
        b.sumFshNonX += s.scores.Fashohah || 0;
        b.sumTrlNonX += s.scores.Tartil || 0;
        b.cntNonX++;
      }
    });

    const rows = [];
    map.forEach(b => {
      if (b.cntNonX === 0) return;
      if (b.totalPeserta < prState.minPeserta) return;
      rows.push({
        label: b.label,
        korcam: b.korcam,
        tpq: b.tpq,
        totalPeserta: b.totalPeserta,
        dinilai: b.cntNonX,
        l: b.l,
        tl: b.tl,
        x: b.x,
        pctLulus: b.totalPeserta > 0 ? (b.l / b.totalPeserta) * 100 : 0,
        avgTotal: b.sumNonX / b.cntNonX,
        avg8: (b.sumNonX / b.cntNonX) / RANK_TIE_ORDER.length,
        avgFsh: b.sumFshNonX / b.cntNonX,
        avgTrl: b.sumTrlNonX / b.cntNonX
      });
    });

    rows.sort((a, b) => {
      const da = r4(b.avg8) - r4(a.avg8);
      if (da !== 0) return da;
      const dp = r4(b.pctLulus) - r4(a.pctLulus);
      if (dp !== 0) return dp;
      const df = r4(b.avgFsh) - r4(a.avgFsh);
      if (df !== 0) return df;
      const dt = r4(b.avgTrl) - r4(a.avgTrl);
      if (dt !== 0) return dt;
      return b.totalPeserta - a.totalPeserta;
    });

    return rows.map((r, i) => {
      let rank = i + 1;
      if (i > 0 && r4(rows[i - 1].avg8) === r4(r.avg8) && r4(rows[i - 1].pctLulus) === r4(r.pctLulus) && r4(rows[i - 1].avgFsh) === r4(r.avgFsh) && r4(rows[i - 1].avgTrl) === r4(r.avgTrl)) {
        rank = i; // akan diselaraskan di bawah
      }
      return Object.assign({}, r, { rank });
    }).reduce((acc, item, i) => {
      if (i > 0 && r4(acc[i - 1].avg8) === r4(item.avg8) && r4(acc[i - 1].pctLulus) === r4(item.pctLulus) && r4(acc[i - 1].avgFsh) === r4(item.avgFsh) && r4(acc[i - 1].avgTrl) === r4(item.avgTrl)) {
        item.rank = acc[i - 1].rank;
      } else {
        item.rank = i + 1;
      }
      acc.push(item);
      return acc;
    }, []);
  }

  function applyTopN(rankedList) {
    if (!prState.topN || prState.topN <= 0) return rankedList;
    return rankedList.filter(r => r.rank <= prState.topN);
  }

  function filterQualifying(allStudents) {
    if (prState.statusMode === 'L') return allStudents.filter(s => s.status === 'L');
    return allStudents.filter(s => s.status !== 'X');
  }

  function medalBadge(rank, isTied) {
    let style = 'background:var(--surface-2); color:var(--text); border:1px solid var(--border);';
    let label = '#' + rank;
    if (rank === 1) { style = 'background:#facc15; color:#111; border:1px solid #eab308;'; label = '🥇 #1'; }
    else if (rank === 2) { style = 'background:#e4e4e7; color:#111; border:1px solid #a1a1aa;'; label = '🥈 #2'; }
    else if (rank === 3) { style = 'background:#d97706; color:#fff; border:1px solid #b45309;'; label = '🥉 #3'; }
    return `<span style="display:inline-flex; align-items:center; gap:3px; padding:3px 7px; border-radius:999px; font-weight:800; font-size:11px; white-space:nowrap; ${style}">${label}</span>${isTied ? '<div style="font-size:9.5px; color:#facc15; font-weight:700; margin-top:2px;">Kembar</div>' : ''}`;
  }

  function populateDropdowns(allStudents) {
    // Gelombang
    const waveSel = $('pr-filter-wave');
    if (waveSel) {
      const waves = Array.from(new Set((state.participants || []).map(p => String(p.gelombang || '').trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
      const cur = prState.wave;
      waveSel.innerHTML = `<option value="ALL">Semua Gelombang</option>` + waves.map(w => `<option value="${esc(w)}" ${w === cur ? 'selected' : ''}>${esc(w)}</option>`).join('');
    }
    // Korcam
    const korSel = $('pr-filter-korcam');
    if (korSel) {
      const kors = Array.from(new Set(allStudents.map(s => s.korcam).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));
      if (prState.korcamFilter !== 'ALL' && !kors.includes(prState.korcamFilter)) prState.korcamFilter = 'ALL';
      korSel.innerHTML = `<option value="ALL">Semua Korcam</option>` + kors.map(k => `<option value="${esc(k)}" ${k === prState.korcamFilter ? 'selected' : ''}>${esc(k)}</option>`).join('');
    }
    // Lembaga
    const lembSel = $('pr-filter-lembaga');
    if (lembSel) {
      const lembs = Array.from(new Set(allStudents.map(s => s.lembagaLabel).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));
      if (prState.lembagaFilter !== 'ALL' && !lembs.includes(prState.lembagaFilter)) prState.lembagaFilter = 'ALL';
      lembSel.innerHTML = `<option value="ALL">Semua Lembaga</option>` + lembs.map(l => `<option value="${esc(l)}" ${l === prState.lembagaFilter ? 'selected' : ''}>${esc(l)}</option>`).join('');
    }
  }

  function renderStudentTable(rankedList, showLembagaCol) {
    if (!rankedList.length) {
      return '<div style="text-align:center; padding:22px; color:var(--muted); font-size:13px;">Belum ada peserta yang memenuhi kriteria filter.</div>';
    }
    return `<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:68px; text-align:center;">Juara</th>
            <th style="min-width:150px;">Peserta${showLembagaCol ? ' / Lembaga' : ''}</th>
            ${RANK_TIE_ORDER.map(s => `<th style="width:44px; text-align:center; font-size:10.5px;">${SHORT_MAP[s]}</th>`).join('')}
            <th style="width:62px; text-align:center;">Total</th>
            <th style="width:56px; text-align:center;">Rata2</th>
          </tr>
        </thead>
        <tbody>
          ${rankedList.map(r => `<tr>
            <td style="text-align:center; vertical-align:middle;">
              ${medalBadge(r.rank, r.isTied)}
              ${!r.isTied && r.tieNote ? `<div style="font-size:9.5px; color:var(--muted); margin-top:2px;">${esc(r.tieNote)}</div>` : ''}
            </td>
            <td>
              <div style="font-weight:700;">${esc(r.nama)}</div>
              <div style="font-size:11px; color:var(--muted);">${showLembagaCol ? esc(r.lembagaLabel) + ' • ' : ''}${esc(r.gelombang || '-')}${r.status !== 'L' ? ` • <b style="color:#f87171;">${esc(r.status)}</b>` : ''}</div>
            </td>
            ${RANK_TIE_ORDER.map(s => {
              const v = Number(r.scores[s] || 0);
              return `<td style="text-align:center; font-size:11.5px; ${v > 0 && v < PASS_MIN ? 'color:#f87171; font-weight:700;' : ''}">${v.toFixed(1)}</td>`;
            }).join('')}
            <td style="text-align:center; font-weight:800; color:var(--gold);">${r.total.toFixed(2)}</td>
            <td style="text-align:center; font-weight:700;">${r.avg.toFixed(2)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  }

  function renderPeringkat() {
    bindPeringkatEvents();
    const contentEl = $('pr-content');
    const summaryEl = $('pr-summary-bar');
    if (!contentEl) return;

    const allStudents = buildStudentRecords();
    populateDropdowns(allStudents);

    // Sinkronkan tampilan tab & filter kontekstual
    document.querySelectorAll('[data-pr-tab]').forEach(btn => {
      const active = btn.dataset.prTab === prState.tab;
      btn.classList.toggle('btn-gold', active);
      btn.classList.toggle('btn-dark', !active);
    });
    $('pr-wrap-korcam')?.classList.toggle('hidden', prState.tab !== 'korcam');
    $('pr-wrap-lembaga')?.classList.toggle('hidden', prState.tab !== 'lembaga');
    $('pr-wrap-min')?.classList.toggle('hidden', prState.tab !== 'best-lembaga');

    // Ringkasan cepat (ala SKL.html)
    const cntL = allStudents.filter(s => s.status === 'L').length;
    const cntTL = allStudents.filter(s => s.status === 'TL').length;
    const cntX = allStudents.filter(s => s.status === 'X').length;
    const korSet = new Set(allStudents.map(s => s.korcam));
    const lembSet = new Set(allStudents.map(s => s.lembagaLabel));
    const scored = allStudents.filter(s => s.status !== 'X');
    const globalAvg = scored.length ? scored.reduce((a, b) => a + b.avg, 0) / scored.length : 0;

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="stat-pill"><div class="stat-label">Korcam</div><div class="stat-value" style="font-size:18px;">${korSet.size}</div></div>
        <div class="stat-pill"><div class="stat-label">Lembaga</div><div class="stat-value" style="font-size:18px;">${lembSet.size}</div></div>
        <div class="stat-pill"><div class="stat-label">Peserta</div><div class="stat-value" style="font-size:18px;">${allStudents.length}</div></div>
        <div class="stat-pill"><div class="stat-label">Lulus (L)</div><div class="stat-value" style="font-size:18px; color:#4ade80;">${cntL}</div></div>
        <div class="stat-pill"><div class="stat-label">TL / X</div><div class="stat-value" style="font-size:18px; color:#f87171;">${cntTL} / <span style="color:var(--muted);">${cntX}</span></div></div>
        <div class="stat-pill"><div class="stat-label">Rata-rata</div><div class="stat-value" style="font-size:18px; color:var(--gold);">${globalAvg.toFixed(2)}</div></div>`;
    }

    const q = prState.search.trim().toLowerCase();
    const qualifying = filterQualifying(allStudents);

    if (prState.tab === 'all') {
      const ranked = applyTopN(rankStudents(qualifying)).filter(r =>
        !q || r.nama.toLowerCase().includes(q) || r.lembagaLabel.toLowerCase().includes(q) || r.korcam.toLowerCase().includes(q)
      );
      contentEl.innerHTML = renderStudentTable(ranked, true);
      return;
    }

    if (prState.tab === 'korcam') {
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.korcamFilter !== 'ALL' && s.korcam !== prState.korcamFilter) return;
        if (!groups.has(s.korcam)) groups.set(s.korcam, []);
        groups.get(s.korcam).push(s);
      });
      const keys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id'));
      if (!keys.length) {
        contentEl.innerHTML = '<div style="text-align:center; padding:24px; color:var(--muted);">Belum ada data Korcam yang memenuhi filter.</div>';
        return;
      }
      const htmlParts = [];
      keys.forEach(k => {
        const list = applyTopN(rankStudents(groups.get(k))).filter(r =>
          !q || r.nama.toLowerCase().includes(q) || r.lembagaLabel.toLowerCase().includes(q) || k.toLowerCase().includes(q)
        );
        if (!list.length) return;
        htmlParts.push(`<div style="margin-bottom:16px;">
          <div class="row-between" style="margin-bottom:6px; padding-bottom:4px; border-bottom:1px solid var(--border);">
            <b style="font-size:14px; color:var(--gold);">Korcam ${esc(k)}</b>
            <span class="badge badge-dark">${groups.get(k).length} peserta</span>
          </div>
          ${renderStudentTable(list, true)}
        </div>`);
      });
      contentEl.innerHTML = htmlParts.join('') || '<div style="text-align:center; padding:24px; color:var(--muted);">Tidak ada hasil yang cocok dengan pencarian.</div>';
      return;
    }

    if (prState.tab === 'lembaga') {
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.lembagaFilter !== 'ALL' && s.lembagaLabel !== prState.lembagaFilter) return;
        if (!groups.has(s.lembagaLabel)) groups.set(s.lembagaLabel, []);
        groups.get(s.lembagaLabel).push(s);
      });
      const keys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id'));
      if (!keys.length) {
        contentEl.innerHTML = '<div style="text-align:center; padding:24px; color:var(--muted);">Belum ada data Lembaga yang memenuhi filter.</div>';
        return;
      }
      const htmlParts = [];
      keys.forEach(k => {
        const list = applyTopN(rankStudents(groups.get(k))).filter(r =>
          !q || r.nama.toLowerCase().includes(q) || k.toLowerCase().includes(q)
        );
        if (!list.length) return;
        htmlParts.push(`<div style="margin-bottom:16px;">
          <div class="row-between" style="margin-bottom:6px; padding-bottom:4px; border-bottom:1px solid var(--border);">
            <b style="font-size:13.5px; color:var(--gold);">${esc(k)}</b>
            <span class="badge badge-dark">${groups.get(k).length} peserta</span>
          </div>
          ${renderStudentTable(list, false)}
        </div>`);
      });
      contentEl.innerHTML = htmlParts.join('') || '<div style="text-align:center; padding:24px; color:var(--muted);">Tidak ada hasil yang cocok dengan pencarian.</div>';
      return;
    }

    if (prState.tab === 'best-lembaga') {
      const rows = applyTopN(buildBestLembaga(allStudents)).filter(r =>
        !q || r.label.toLowerCase().includes(q) || r.korcam.toLowerCase().includes(q)
      );
      if (!rows.length) {
        contentEl.innerHTML = '<div style="text-align:center; padding:24px; color:var(--muted);">Tidak ada lembaga yang memenuhi kriteria filter.</div>';
        return;
      }
      contentEl.innerHTML = `<div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:68px; text-align:center;">Rank</th>
              <th>Lembaga / TPQ</th>
              <th style="width:52px; text-align:center;">Jml</th>
              <th style="width:44px; text-align:center;">L</th>
              <th style="width:44px; text-align:center;">TL</th>
              <th style="width:40px; text-align:center;">X</th>
              <th style="width:66px; text-align:center;">% Lulus</th>
              <th style="width:68px; text-align:center;">Rata FSH</th>
              <th style="width:74px; text-align:center;">Rata Total</th>
              <th style="width:74px; text-align:center;">Rata-rata</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td style="text-align:center;">${medalBadge(r.rank, false)}</td>
              <td>
                <div style="font-weight:700;">${esc(r.tpq)}</div>
                <div style="font-size:11px; color:var(--muted);">${esc(r.korcam)}</div>
              </td>
              <td style="text-align:center; font-weight:700;">${r.totalPeserta}</td>
              <td style="text-align:center; color:#4ade80; font-weight:700;">${r.l}</td>
              <td style="text-align:center; color:#f87171; font-weight:700;">${r.tl}</td>
              <td style="text-align:center; color:var(--muted);">${r.x}</td>
              <td style="text-align:center;">${r.pctLulus.toFixed(1)}%</td>
              <td style="text-align:center;">${r.avgFsh.toFixed(2)}</td>
              <td style="text-align:center; font-weight:700;">${r.avgTotal.toFixed(2)}</td>
              <td style="text-align:center; font-weight:800; color:var(--gold);">${r.avg8.toFixed(2)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    }
  }

  function buildWaReportText() {
    const allStudents = buildStudentRecords();
    const cntL = allStudents.filter(s => s.status === 'L').length;
    const cntTL = allStudents.filter(s => s.status === 'TL').length;
    const cntX = allStudents.filter(s => s.status === 'X').length;
    const korSet = new Set(allStudents.map(s => s.korcam));
    const lembSet = new Set(allStudents.map(s => s.lembagaLabel));
    const dateStr = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    const gelText = prState.wave === 'ALL' ? 'Semua Gelombang' : prState.wave;

    const lines = [
      '*LAPORAN REKAP & PERINGKAT EBTAQ*',
      `Tanggal: ${dateStr}`,
      `Cakupan: ${gelText}`,
      '',
      `1. Jumlah Korcam : ${korSet.size}`,
      `2. Jumlah Lembaga : ${lembSet.size}`,
      `3. Jumlah Peserta : ${allStudents.length}`,
      `4. Lulus (L) : ${cntL}`,
      `5. Tidak Lulus (TL) : ${cntTL}`,
      `6. Status X / Kosong : ${cntX}`,
      ''
    ];

    const qualifying = filterQualifying(allStudents);

    if (prState.tab === 'best-lembaga') {
      lines.push('*🏆 LEMBAGA TERBAIK (Rata-rata)*');
      const top = applyTopN(buildBestLembaga(allStudents));
      top.slice(0, 15).forEach(r => {
        lines.push(`${r.rank}. ${r.label} — Rata: ${r.avg8.toFixed(2)} (L: ${r.l}/${r.totalPeserta})`);
      });
    } else if (prState.tab === 'all') {
      lines.push('*🏆 JUARA SEMUA PESERTA*');
      const top = applyTopN(rankStudents(qualifying));
      top.slice(0, 20).forEach(r => {
        lines.push(`${r.rank}. ${r.nama} (${r.lembagaLabel}) — Total: ${r.total.toFixed(2)}${r.isTied ? ' [Kembar]' : ''}`);
      });
    } else if (prState.tab === 'korcam') {
      lines.push('*🏆 JUARA PER KORCAM*');
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.korcamFilter !== 'ALL' && s.korcam !== prState.korcamFilter) return;
        if (!groups.has(s.korcam)) groups.set(s.korcam, []);
        groups.get(s.korcam).push(s);
      });
      Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id')).forEach(k => {
        lines.push(`\n*Korcam ${k}:*`);
        applyTopN(rankStudents(groups.get(k))).forEach(r => {
          lines.push(`  ${r.rank}. ${r.nama} (${r.tpq}) — ${r.total.toFixed(2)}${r.isTied ? ' [Kembar]' : ''}`);
        });
      });
    } else if (prState.tab === 'lembaga') {
      lines.push('*🏆 JUARA PER LEMBAGA*');
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.lembagaFilter !== 'ALL' && s.lembagaLabel !== prState.lembagaFilter) return;
        if (!groups.has(s.lembagaLabel)) groups.set(s.lembagaLabel, []);
        groups.get(s.lembagaLabel).push(s);
      });
      Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id')).slice(0, 30).forEach(k => {
        lines.push(`\n*${k}:*`);
        applyTopN(rankStudents(groups.get(k))).forEach(r => {
          lines.push(`  ${r.rank}. ${r.nama} — ${r.total.toFixed(2)}${r.isTied ? ' [Kembar]' : ''}`);
        });
      });
    }

    return lines.join('\n');
  }

  function openWaModal() {
    const modal = $('modal-pr-wa');
    const ta = $('pr-wa-text');
    if (!modal || !ta) return;
    ta.value = buildWaReportText();
    modal.classList.remove('hidden');
  }

  function printPeringkat() {
    const allStudents = buildStudentRecords();
    const qualifying = filterQualifying(allStudents);
    const gelText = prState.wave === 'ALL' ? 'Semua Gelombang' : prState.wave;
    const dateStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const tabTitleMap = {
      all: 'PERINGKAT JUARA — SEMUA PESERTA',
      korcam: 'PERINGKAT JUARA — PER KORCAM',
      lembaga: 'PERINGKAT JUARA — PER LEMBAGA',
      'best-lembaga': 'PERINGKAT LEMBAGA TERBAIK (RATA-RATA)'
    };

    const mkStudentPrintTable = (list, withLembaga) => `<table>
      <thead><tr>
        <th style="width:42px;">Juara</th>
        <th>Nama Peserta</th>
        ${withLembaga ? '<th>Lembaga</th>' : ''}
        ${RANK_TIE_ORDER.map(s => `<th style="width:36px;">${SHORT_MAP[s]}</th>`).join('')}
        <th style="width:46px;">Total</th>
        <th style="width:44px;">Rata2</th>
      </tr></thead>
      <tbody>${list.map(r => `<tr>
        <td style="text-align:center; font-weight:700;">#${r.rank}${r.isTied ? '<br><small>Kembar</small>' : ''}</td>
        <td style="white-space:nowrap;"><b>${esc(r.nama)}</b></td>
        ${withLembaga ? `<td>${esc(r.lembagaLabel)}</td>` : ''}
        ${RANK_TIE_ORDER.map(s => `<td style="text-align:center;">${Number(r.scores[s] || 0).toFixed(1)}</td>`).join('')}
        <td style="text-align:center; font-weight:700;">${r.total.toFixed(2)}</td>
        <td style="text-align:center;">${r.avg.toFixed(2)}</td>
      </tr>`).join('')}</tbody>
    </table>`;

    let bodyHtml = '';
    if (prState.tab === 'all') {
      bodyHtml = mkStudentPrintTable(applyTopN(rankStudents(qualifying)), true);
    } else if (prState.tab === 'korcam') {
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.korcamFilter !== 'ALL' && s.korcam !== prState.korcamFilter) return;
        if (!groups.has(s.korcam)) groups.set(s.korcam, []);
        groups.get(s.korcam).push(s);
      });
      bodyHtml = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id')).map(k =>
        `<div class="grp"><h3>Korcam ${esc(k)}</h3>${mkStudentPrintTable(applyTopN(rankStudents(groups.get(k))), true)}</div>`
      ).join('');
    } else if (prState.tab === 'lembaga') {
      const groups = new Map();
      qualifying.forEach(s => {
        if (prState.lembagaFilter !== 'ALL' && s.lembagaLabel !== prState.lembagaFilter) return;
        if (!groups.has(s.lembagaLabel)) groups.set(s.lembagaLabel, []);
        groups.get(s.lembagaLabel).push(s);
      });
      bodyHtml = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id')).map(k =>
        `<div class="grp"><h3>${esc(k)}</h3>${mkStudentPrintTable(applyTopN(rankStudents(groups.get(k))), false)}</div>`
      ).join('');
    } else {
      const rows = applyTopN(buildBestLembaga(allStudents));
      bodyHtml = `<table>
        <thead><tr>
          <th style="width:42px;">Rank</th>
          <th>Lembaga / TPQ</th>
          <th>Korcam</th>
          <th style="width:36px;">Jml</th>
          <th style="width:30px;">L</th>
          <th style="width:30px;">TL</th>
          <th style="width:30px;">X</th>
          <th style="width:52px;">% Lulus</th>
          <th style="width:54px;">Rata FSH</th>
          <th style="width:56px;">Rata Total</th>
          <th style="width:56px;">Rata-rata</th>
        </tr></thead>
        <tbody>${rows.map(r => `<tr>
          <td style="text-align:center; font-weight:700;">#${r.rank}</td>
          <td><b>${esc(r.tpq)}</b></td>
          <td>${esc(r.korcam)}</td>
          <td style="text-align:center;">${r.totalPeserta}</td>
          <td style="text-align:center;">${r.l}</td>
          <td style="text-align:center;">${r.tl}</td>
          <td style="text-align:center;">${r.x}</td>
          <td style="text-align:center;">${r.pctLulus.toFixed(1)}%</td>
          <td style="text-align:center;">${r.avgFsh.toFixed(2)}</td>
          <td style="text-align:center;">${r.avgTotal.toFixed(2)}</td>
          <td style="text-align:center; font-weight:700;">${r.avg8.toFixed(2)}</td>
        </tr>`).join('')}</tbody>
      </table>`;
    }

    const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><title>${tabTitleMap[prState.tab]}</title>
<style>
  @page { size: 215mm 330mm; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10px; margin: 0; }
  .head { text-align: center; border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 10px; }
  .head h1 { font-size: 14px; margin: 0 0 2px; }
  .head .sub { font-size: 10px; color: #333; }
  .meta { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 8px; }
  .grp { page-break-inside: avoid; margin-bottom: 12px; }
  h3 { font-size: 11px; margin: 8px 0 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #222; padding: 4px 4px; text-align: left; }
  th { background: #f1f5f9; text-align: center; font-size: 9px; text-transform: uppercase; }
  tr { page-break-inside: avoid; }
</style></head>
<body>
  <div class="head">
    <h1>${tabTitleMap[prState.tab]}</h1>
    <div class="sub">${esc(gelText)} • Urutan Seri: Total → FSH → TRL → GRB → TJW → SSP → DDH → SLT → WDL</div>
  </div>
  <div class="meta"><span>Status: <b>${prState.statusMode === 'L' ? 'Hanya Lulus (L)' : 'Semua Ber-nilai (Non-X)'}</b></span><span>Dicetak: ${esc(dateStr)}</span></div>
  ${bodyHtml || '<p style="text-align:center;">Tidak ada data.</p>'}
  <script>window.onload = function(){ window.print(); };<\/script>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk mencetak.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }


  function buildAllWavesRecords() {
    const prev = prState.wave;
    prState.wave = 'ALL';
    const res = buildStudentRecords();
    prState.wave = prev;
    return res;
  }

  function printPaketLaporan() {
    const allStudents = buildAllWavesRecords();
    if (!allStudents.length) {
      toast('Tidak ada data peserta untuk dicetak.');
      return;
    }
    const qualifying = filterQualifying(allStudents);
    const cntL = allStudents.filter(s => s.status === 'L').length;
    const cntTL = allStudents.filter(s => s.status === 'TL').length;
    const cntX = allStudents.filter(s => s.status === 'X').length;
    const korSet = new Set(allStudents.map(s => s.korcam));
    const lembSet = new Set(allStudents.map(s => s.lembagaLabel));
    const nonX = allStudents.filter(s => s.status !== 'X');
    const globalAvg = nonX.length ? nonX.reduce((a, b) => a + b.avg, 0) / nonX.length : 0;
    const pctLulusGlobal = allStudents.length ? (cntL / allStudents.length) * 100 : 0;
    const dateStr = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    const scopeLabel = prState.statusMode === 'L' ? 'Hanya Lulus (L)' : 'Semua Ber-nilai (Non-X)';

    // 1. 10 Besar Per Periode (seluruh peserta seluruh gelombang)
    const top10 = rankStudents(qualifying).filter(r => r.rank <= 10);
    const sec1Html = top10.length ? `<table>
      <thead><tr>
        <th style="width:42px;">Juara</th>
        <th>Nama Peserta</th>
        <th>Lembaga</th>
        ${RANK_TIE_ORDER.map(s => `<th style="width:32px;">${SHORT_MAP[s]}</th>`).join('')}
        <th style="width:44px;">Total</th>
        <th style="width:42px;">Rata2</th>
      </tr></thead>
      <tbody>${top10.map(r => `<tr>
        <td style="text-align:center; font-weight:700;">#${r.rank}${r.isTied ? '<br><small>Kembar</small>' : ''}</td>
        <td style="white-space:nowrap;"><b>${esc(r.nama)}</b></td>
        <td>${esc(r.lembagaLabel)}</td>
        ${RANK_TIE_ORDER.map(s => `<td style="text-align:center;">${Number(r.scores[s] || 0).toFixed(1)}</td>`).join('')}
        <td style="text-align:center; font-weight:700;">${r.total.toFixed(2)}</td>
        <td style="text-align:center;">${r.avg.toFixed(2)}</td>
      </tr>`).join('')}</tbody>
    </table>` : '<p class="empty">Belum ada data peserta.</p>';

    // 2. 3 Besar Per Korcam
    const korGroups = new Map();
    qualifying.forEach(s => {
      if (!korGroups.has(s.korcam)) korGroups.set(s.korcam, []);
      korGroups.get(s.korcam).push(s);
    });
    const sec2Html = Array.from(korGroups.keys()).sort((a, b) => a.localeCompare(b, 'id')).map(k => {
      const top3 = rankStudents(korGroups.get(k)).filter(r => r.rank <= 3);
      return `<div class="card-box">
        <div class="card-title">Korcam ${esc(k)} <span>(${korGroups.get(k).length} peserta)</span></div>
        <table>
          <thead><tr>
            <th style="width:38px;">Juara</th>
            <th>Nama Peserta</th>
            <th>Lembaga</th>
            <th style="width:42px;">Total</th>
            <th style="width:40px;">Rata2</th>
          </tr></thead>
          <tbody>${top3.map(r => `<tr>
            <td style="text-align:center; font-weight:700;">#${r.rank}${r.isTied ? ' *' : ''}</td>
            <td style="white-space:nowrap;"><b>${esc(r.nama)}</b></td>
            <td>${esc(r.tpq)}</td>
            <td style="text-align:center; font-weight:700;">${r.total.toFixed(2)}</td>
            <td style="text-align:center;">${r.avg.toFixed(2)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
    }).join('') || '<p class="empty">Belum ada data Korcam.</p>';

    // 3. Terbaik Per Lembaga (Juara 1 tiap TPQ/Lembaga, mendukung kembar)
    const lembGroups = new Map();
    qualifying.forEach(s => {
      if (!lembGroups.has(s.lembagaLabel)) lembGroups.set(s.lembagaLabel, []);
      lembGroups.get(s.lembagaLabel).push(s);
    });
    const lembKeys = Array.from(lembGroups.keys()).sort((a, b) => a.localeCompare(b, 'id'));
    const sec3Rows = [];
    let noL = 1;
    lembKeys.forEach(lbl => {
      const grp = lembGroups.get(lbl);
      const winners = rankStudents(grp).filter(r => r.rank === 1);
      winners.forEach(w => {
        sec3Rows.push(`<tr>
          <td style="text-align:center;">${noL++}</td>
          <td style="white-space:nowrap;">${esc(w.korcam)}</td>
          <td style="white-space:nowrap;"><b>${esc(w.tpq)}</b></td>
          <td style="white-space:nowrap;">${esc(w.nama)}${w.isTied ? ' <small>(Kembar)</small>' : ''}</td>
          <td style="text-align:center;">${Number(w.scores.Fashohah || 0).toFixed(1)}</td>
          <td style="text-align:center; font-weight:700;">${w.total.toFixed(2)}</td>
          <td style="text-align:center;">${w.avg.toFixed(2)}</td>
        </tr>`);
      });
    });
    const sec3Html = sec3Rows.length ? `<table>
      <thead><tr>
        <th style="width:26px;">No</th>
        <th style="width:1%; white-space:nowrap;">Korcam</th>
        <th style="white-space:nowrap;">Nama TPQ / Lembaga</th>
        <th>Peserta Terbaik (#1)</th>
        <th style="width:36px;">FSH</th>
        <th style="width:44px;">Total</th>
        <th style="width:42px;">Rata2</th>
      </tr></thead>
      <tbody>${sec3Rows.join('')}</tbody>
    </table>` : '<p class="empty">Belum ada data terbaik lembaga.</p>';

    // 4. Lembaga Terbaik (berdasarkan rata-rata)
    const bestLembs = buildBestLembaga(allStudents);
    const sec4Html = bestLembs.length ? `<table>
      <thead><tr>
        <th style="width:36px;">Rank</th>
        <th style="width:1%; white-space:nowrap;">Korcam</th>
        <th style="white-space:nowrap;">Lembaga / TPQ</th>
        <th style="width:32px;">Jml</th>
        <th style="width:26px;">L</th>
        <th style="width:26px;">TL</th>
        <th style="width:26px;">X</th>
        <th style="width:46px;">% Lulus</th>
        <th style="width:48px;">Rata FSH</th>
        <th style="width:50px;">Rata Total</th>
        <th style="width:50px;">Rata-rata</th>
      </tr></thead>
      <tbody>${bestLembs.map(r => `<tr>
        <td style="text-align:center; font-weight:700;">#${r.rank}</td>
        <td style="white-space:nowrap;">${esc(r.korcam)}</td>
        <td style="white-space:nowrap;"><b>${esc(r.tpq)}</b></td>
        <td style="text-align:center;">${r.totalPeserta}</td>
        <td style="text-align:center;">${r.l}</td>
        <td style="text-align:center;">${r.tl}</td>
        <td style="text-align:center;">${r.x}</td>
        <td style="text-align:center;">${r.pctLulus.toFixed(1)}%</td>
        <td style="text-align:center;">${r.avgFsh.toFixed(2)}</td>
        <td style="text-align:center;">${r.avgTotal.toFixed(2)}</td>
        <td style="text-align:center; font-weight:700;">${r.avg8.toFixed(2)}</td>
      </tr>`).join('')}</tbody>
    </table>` : '<p class="empty">Belum ada data lembaga.</p>';

    // 5. Ulasan Materi (8 Mata Uji)
    const materiStats = RANK_TIE_ORDER.map(subj => {
      let sum = 0, cnt = 0, max = 0, min = 999, remedial = 0;
      allStudents.forEach(s => {
        if (s.status === 'X') return;
        const v = Number(s.scores[subj] || 0);
        sum += v; cnt++;
        if (v > max) max = v;
        if (v > 0 && v < min) min = v;
        if (v < PASS_MIN) remedial++;
      });
      const avg = cnt ? sum / cnt : 0;
      const pctTuntas = cnt ? ((cnt - remedial) / cnt) * 100 : 0;
      return { subj, avg, max, min: min === 999 ? 0 : min, remedial, cnt, pctTuntas };
    });
    const sortedMat = materiStats.slice().sort((a, b) => b.avg - a.avg);
    const terkuat = sortedMat[0];
    const terlemah = sortedMat[sortedMat.length - 1];
    const sec5Html = `<table>
      <thead><tr>
        <th style="width:28px;">No</th>
        <th>Mata Uji</th>
        <th style="width:58px;">Rata-rata</th>
        <th style="width:52px;">Tertinggi</th>
        <th style="width:52px;">Terendah</th>
        <th style="width:66px;">Nilai &lt; 6.0</th>
        <th style="width:62px;">% Tuntas</th>
        <th style="width:105px;">Status</th>
      </tr></thead>
      <tbody>${materiStats.map((m, i) => `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td><b>${esc(m.subj)}</b> (${SHORT_MAP[m.subj]})</td>
        <td style="text-align:center; font-weight:700; ${m.avg < PASS_MIN ? 'color:#b91c1c;' : ''}">${m.avg.toFixed(2)}</td>
        <td style="text-align:center;">${m.max.toFixed(2)}</td>
        <td style="text-align:center;">${m.min.toFixed(2)}</td>
        <td style="text-align:center;">${m.remedial} anak</td>
        <td style="text-align:center;">${m.pctTuntas.toFixed(1)}%</td>
        <td style="text-align:center; font-weight:700; color:${m.avg < PASS_MIN ? '#b91c1c' : (m.pctTuntas >= 95 ? '#15803d' : '#b45309')};">${m.avg < PASS_MIN ? 'PERLU REMIDIAL' : (m.pctTuntas >= 95 ? 'SANGAT BAIK' : 'TUNTAS')}</td>
      </tr>`).join('')}</tbody>
    </table>
    ${terkuat && terlemah ? `<div class="insight-box">
      <b>Ringkasan Ulasan Materi:</b>
      Materi dengan rata-rata tertinggi adalah <b>${esc(terkuat.subj)}</b> (${terkuat.avg.toFixed(2)}, tuntas ${terkuat.pctTuntas.toFixed(1)}%),
      sedangkan materi yang paling perlu penguatan adalah <b>${esc(terlemah.subj)}</b> (${terlemah.avg.toFixed(2)}, ${terlemah.remedial} peserta di bawah KKM 6.0).
    </div>` : ''}`;

    const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><title>Paket Laporan Peringkat &amp; Ulasan E-EBTAQ</title>
<style>
  @page { size: 215mm 330mm; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 9.5px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cover-head { text-align: center; border-bottom: 2px solid #111; padding-bottom: 7px; margin-bottom: 10px; }
  .cover-head h1 { font-size: 15px; margin: 0 0 3px; letter-spacing: 0.3px; }
  .cover-head .sub { font-size: 9.5px; color: #333; }
  .kpi-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; margin-bottom: 12px; }
  .kpi { border: 1px solid #222; padding: 5px 4px; text-align: center; background: #f8fafc; }
  .kpi .lbl { font-size: 8px; text-transform: uppercase; color: #444; font-weight: 700; }
  .kpi .val { font-size: 12px; font-weight: 800; margin-top: 2px; }
  .section-block { margin-bottom: 14px; }
  .page-break { page-break-before: always; }
  .sec-title { background: #18181b; color: #facc15; padding: 5px 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin: 0 0 6px; letter-spacing: 0.3px; }
  .sec-sub { font-size: 8.5px; color: #444; margin: -2px 0 6px; }
  .card-box { page-break-inside: avoid; margin-bottom: 9px; border: 1px solid #999; padding: 5px 6px; }
  .card-title { font-weight: 700; font-size: 10px; margin-bottom: 4px; border-bottom: 1px solid #ccc; padding-bottom: 2px; }
  .card-title span { font-weight: 400; color: #555; font-size: 8.5px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 2px; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #222; padding: 3.5px 4px; text-align: left; vertical-align: middle; font-size: 9px; }
  th { background: #f1f5f9; text-align: center; font-size: 8.2px; text-transform: uppercase; }
  tr { page-break-inside: avoid; }
  .insight-box { border: 1px solid #222; background: #fefce8; padding: 6px 8px; margin-top: 6px; font-size: 9.2px; line-height: 1.45; }
  .empty { text-align: center; color: #666; font-style: italic; margin: 8px 0; }
</style></head>
<body>
  <div class="cover-head">
    <h1>LAPORAN PERINGKAT &amp; ULASAN E-EBTAQ</h1>
    <div class="sub">Cakupan: Seluruh Peserta &amp; Gelombang (${esc(scopeLabel)}) • Urutan Seri: Total → FSH → TRL → GRB → TJW → SSP → DDH → SLT → WDL • Dicetak: ${esc(dateStr)}</div>
  </div>
  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Korcam</div><div class="val">${korSet.size}</div></div>
    <div class="kpi"><div class="lbl">Lembaga</div><div class="val">${lembSet.size}</div></div>
    <div class="kpi"><div class="lbl">Peserta</div><div class="val">${allStudents.length}</div></div>
    <div class="kpi"><div class="lbl">Lulus (L)</div><div class="val">${cntL}</div></div>
    <div class="kpi"><div class="lbl">TL</div><div class="val">${cntTL}</div></div>
    <div class="kpi"><div class="lbl">Status X</div><div class="val">${cntX}</div></div>
    <div class="kpi"><div class="lbl">Rata-rata</div><div class="val">${globalAvg.toFixed(2)}</div></div>
  </div>

  <div class="section-block">
    <div class="sec-title">1. 10 Besar Per Periode (Semua Gelombang)</div>
    ${sec1Html}
  </div>

  <div class="section-block">
    <div class="sec-title">2. 3 Besar Per Korcam</div>
    <div class="sec-sub">Tanda * menandakan nilai kembar identik pada peringkat tersebut.</div>
    ${sec2Html}
  </div>

  <div class="section-block page-break">
    <div class="sec-title">3. Terbaik Per Lembaga (Juara #1 Tiap TPQ / Lembaga)</div>
    ${sec3Html}
  </div>

  <div class="section-block page-break">
    <div class="sec-title">4. Lembaga Terbaik (Berdasarkan Rata-rata Nilai)</div>
    <div class="sec-sub">Minimal peserta aktif: ${prState.minPeserta > 1 ? '≥ ' + prState.minPeserta : 'Semua'} • Persentase lulus keseluruhan: ${pctLulusGlobal.toFixed(1)}%.</div>
    ${sec4Html}
  </div>

  <div class="section-block" style="page-break-inside:avoid;">
    <div class="sec-title">5. Ulasan Materi (8 Mata Uji)</div>
    <div class="sec-sub">Dihitung dari seluruh peserta ber-nilai (non-X) lintas gelombang.</div>
    ${sec5Html}
  </div>

  <script>window.onload = function(){ window.print(); };<\/script>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) {
      toast('Popup diblokir browser. Izinkan popup untuk mencetak.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function bindPeringkatEvents() {
    if (prBound) return;
    prBound = true;

    document.querySelectorAll('[data-pr-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        prState.tab = btn.dataset.prTab;
        renderPeringkat();
      });
    });
    $('pr-filter-wave')?.addEventListener('change', e => { prState.wave = e.target.value; renderPeringkat(); });
    $('pr-filter-status')?.addEventListener('change', e => { prState.statusMode = e.target.value; renderPeringkat(); });
    $('pr-filter-topn')?.addEventListener('change', e => { prState.topN = parseInt(e.target.value, 10) || 0; renderPeringkat(); });
    $('pr-filter-min')?.addEventListener('change', e => { prState.minPeserta = parseInt(e.target.value, 10) || 1; renderPeringkat(); });
    $('pr-filter-korcam')?.addEventListener('change', e => { prState.korcamFilter = e.target.value; renderPeringkat(); });
    $('pr-filter-lembaga')?.addEventListener('change', e => { prState.lembagaFilter = e.target.value; renderPeringkat(); });
    $('pr-search')?.addEventListener('input', e => { prState.search = e.target.value; renderPeringkat(); });
    $('btn-pr-wa')?.addEventListener('click', openWaModal);
    $('btn-pr-print')?.addEventListener('click', printPeringkat);
    $('btn-pr-print-all')?.addEventListener('click', printPaketLaporan);

    const waModal = $('modal-pr-wa');
    if (waModal) {
      const closeWa = () => waModal.classList.add('hidden');
      $('btn-close-pr-wa')?.addEventListener('click', closeWa);
      waModal.addEventListener('click', e => { if (e.target === waModal) closeWa(); });
      $('btn-copy-pr-wa')?.addEventListener('click', () => {
        const ta = $('pr-wa-text');
        if (!ta) return;
        ta.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(ta.value).then(() => toast('Laporan WA disalin!')).catch(() => { document.execCommand('copy'); toast('Laporan WA disalin!'); });
        } else {
          document.execCommand('copy');
          toast('Laporan WA disalin!');
        }
      });
      $('btn-send-pr-wa')?.addEventListener('click', () => {
        const ta = $('pr-wa-text');
        if (!ta) return;
        window.open('https://wa.me/?text=' + encodeURIComponent(ta.value), '_blank');
      });
    }
  }

  window.renderAdminPeringkat = renderPeringkat;
})();
