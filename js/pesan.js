/* E-EBTAQ Penguji - Modul Pesan Internal & Broadcast (Gaya WA) */
'use strict';

const MSG_READ_KEY = 'eebtaq_msg_seen_ids_v1';
let msgPollTimer = null;

function getSeenMessageIds() {
  try {
    const raw = localStorage.getItem(MSG_READ_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) {
    return new Set();
  }
}

function saveSeenMessageIds(setObj) {
  try {
    localStorage.setItem(MSG_READ_KEY, JSON.stringify(Array.from(setObj).slice(-200)));
  } catch (e) {}
}

function getAllRecipientsForMsg() {
  const me = state.session ? String(state.session.user || '').toUpperCase() : '';
  const base = ['ADMIN', 'Fashohah', 'Tartil', 'Gharib', 'Tajwid', 'DDH', 'SSP', 'Sholat', 'Wudhu'];
  return base.filter(x => x.toUpperCase() !== me);
}

function isMessageForMe(m) {
  if (!state.session) return false;
  const me = String(state.session.user || '').toUpperCase();
  const to = String(m.to || '').toUpperCase();
  const from = String(m.from || '').toUpperCase();
  return to === 'SEMUA' || to === me || from === me;
}

function isUnreadForMe(m, seenSet) {
  if (!state.session) return false;
  const me = String(state.session.user || '').toUpperCase();
  const from = String(m.from || '').toUpperCase();
  const to = String(m.to || '').toUpperCase();
  if (from === me) return false;
  if (to !== 'SEMUA' && to !== me) return false;
  return !seenSet.has(m.id);
}

function updateUnreadBadges(unreadCount) {
  ['home-pesan-badge', 'sidebar-pesan-badge', 'admin-card-pesan-badge'].forEach(id => {
    const el = $(id);
    if (!el) return;
    if (unreadCount > 0) {
      el.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function showMessagePopup(msg) {
  const popup = $('msg-popup');
  if (!popup) return;
  const isBcast = String(msg.to || '').toUpperCase() === 'SEMUA';
  $('msg-popup-title').textContent = (isBcast ? '📢 Broadcast dari ' : '💬 Pesan dari ') + msg.from;
  $('msg-popup-body').textContent = msg.text;
  popup.classList.remove('hidden');
  if (navigator.vibrate) {
    try { navigator.vibrate([120, 60, 120]); } catch (e) {}
  }
  $('btn-msg-popup-open').onclick = () => {
    popup.classList.add('hidden');
    showView('pesan');
  };
  $('btn-msg-popup-close').onclick = () => popup.classList.add('hidden');
}

function markAllVisibleMessagesSeen() {
  const seen = getSeenMessageIds();
  (state.messages || []).forEach(m => {
    if (isMessageForMe(m)) seen.add(m.id);
  });
  saveSeenMessageIds(seen);
  updateUnreadBadges(0);
}

function populateMessageRecipients() {
  const sel = $('pesan-to');
  if (!sel) return;
  const current = sel.value;
  const recs = getAllRecipientsForMsg();
  sel.innerHTML = '<option value="SEMUA">📢 Broadcast (Semua)</option>' +
    recs.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
  if (current && Array.from(sel.options).some(o => o.value === current)) {
    sel.value = current;
  }
}

function renderPesanView() {
  populateMessageRecipients();

  const bSend = $('btn-send-pesan');
  if (bSend) bSend.onclick = sendInternalMessage;
  const bRef = $('btn-refresh-pesan');
  if (bRef) bRef.onclick = () => fetchMessages(false);
  const fSel = $('pesan-filter');
  if (fSel) fSel.onchange = renderPesanView;
  const txt = $('pesan-text');
  if (txt) {
    txt.onkeydown = e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendInternalMessage();
      }
    };
  }

  const filterTo = fSel ? fSel.value : 'all';
  const wrap = $('pesan-list');
  if (!wrap || !state.session) return;

  const me = String(state.session.user || '').toUpperCase();
  const mine = (state.messages || [])
    .filter(isMessageForMe)
    .filter(m => filterTo === 'broadcast' ? String(m.to || '').toUpperCase() === 'SEMUA' : true)
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))); // kronologis atas ke bawah seperti WA

  wrap.className = 'wa-chat-body';

  if (!mine.length) {
    wrap.innerHTML = '<div class="wa-empty">Belum ada pesan. Mulai percakapan di bawah.</div>';
    markAllVisibleMessagesSeen();
    return;
  }

  wrap.innerHTML = mine.map(m => {
    const isMine = String(m.from || '').toUpperCase() === me;
    const isBcast = String(m.to || '').toUpperCase() === 'SEMUA';
    const timeStr = m.time ? new Date(m.time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
    const senderLabel = isMine
      ? (isBcast ? '📢 Broadcast' : '→ ' + esc(m.to))
      : (isBcast ? '📢 ' + esc(m.from) + ' (Broadcast)' : esc(m.from));

    return `<div class="wa-row ${isMine ? 'mine' : 'theirs'}">
      <div class="wa-bubble ${isMine ? 'mine' : 'theirs'} ${isBcast ? 'broadcast' : ''}">
        <div class="wa-sender">${senderLabel}</div>
        <div class="wa-text">${esc(m.text)}</div>
        <div class="wa-time">${esc(timeStr)}${isMine ? ' <span class="wa-tick">✓✓</span>' : ''}</div>
      </div>
    </div>`;
  }).join('');

  wrap.scrollTop = wrap.scrollHeight;
  markAllVisibleMessagesSeen();
}

async function fetchMessages(silent) {
  if (!state.session) return;
  try {
    const res = await fetch(DEFAULT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'listMessages', user: state.session.user })
    });
    const data = await res.json();
    if (data && (data.ok || data.success) && Array.isArray(data.messages)) {
      const prevSeen = getSeenMessageIds();
      const prevIds = new Set((state.messages || []).map(m => m.id));
      state.messages = data.messages;

      const unreadList = state.messages.filter(m => isUnreadForMe(m, prevSeen));
      if (state.currentView === 'pesan') {
        renderPesanView();
      } else {
        updateUnreadBadges(unreadList.length);
        const newestNew = unreadList.find(m => !prevIds.has(m.id));
        if (newestNew && prevIds.size > 0) {
          showMessagePopup(newestNew);
        }
      }
      if (!silent) toast('Pesan diperbarui (' + state.messages.length + ')');
    } else if (!silent) {
      toast('Gagal memuat pesan: ' + ((data && data.error) || 'Periksa api-penguji.gs'));
    }
  } catch (e) {
    if (!silent) toast('Gagal terhubung ke server pesan.');
  }
}

async function sendInternalMessage() {
  const to = $('pesan-to') ? $('pesan-to').value : 'SEMUA';
  const input = $('pesan-text');
  const text = input ? input.value.trim() : '';
  if (!text) {
    toast('Tulis isi pesan terlebih dahulu.');
    return;
  }
  const btn = $('btn-send-pesan');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(DEFAULT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendMessage',
        from: state.session.user,
        to: to,
        text: text
      })
    });
    const data = await res.json();
    if (data && (data.ok || data.success)) {
      if (input) input.value = '';
      if (data.message) {
        state.messages = (state.messages || []).concat([data.message]);
        const seen = getSeenMessageIds();
        seen.add(data.message.id);
        saveSeenMessageIds(seen);
      }
      renderPesanView();
      toast(to === 'SEMUA' ? 'Broadcast terkirim!' : 'Pesan terkirim ke ' + to);
    } else {
      toast('Gagal kirim: ' + ((data && data.error) || 'Respons tidak valid'));
    }
  } catch (e) {
    toast('Gagal mengirim pesan.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function startMessagePolling() {
  stopMessagePolling();
  fetchMessages(true);
  msgPollTimer = setInterval(() => {
    if (state.session && !document.hidden) fetchMessages(true);
  }, 25000);
}

function stopMessagePolling() {
  if (msgPollTimer) {
    clearInterval(msgPollTimer);
    msgPollTimer = null;
  }
}