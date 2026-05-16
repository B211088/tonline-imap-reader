const state = {
  accounts: [],         // [{user, pass}]
  activeAccount: null,  // index
  messages: [],
  activeMail: null
};

const $ = (id) => document.getElementById(id);

// ===== Parse input =====
$('loadBtn').addEventListener('click', () => {
  const raw = $('accountInput').value.trim();
  if (!raw) return alert('Vui lòng nhập danh sách mail|password');

  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const accounts = [];
  for (const line of lines) {
    const sep = line.indexOf('|');
    if (sep === -1) continue;
    const user = line.slice(0, sep).trim();
    const pass = line.slice(sep + 1).trim();
    if (user && pass) accounts.push({ user, pass });
  }

  if (accounts.length === 0) return alert('Không tìm thấy dòng hợp lệ. Format: mail|password');

  state.accounts = accounts;
  state.activeAccount = null;
  state.messages = [];
  state.activeMail = null;
  renderAccounts();
  resetMailList();
  resetMailView();
});

function renderAccounts() {
  const list = $('accountList');
  $('accountCount').textContent = state.accounts.length;
  list.innerHTML = '';
  state.accounts.forEach((acc, idx) => {
    const li = document.createElement('li');
    li.className = 'account-item' + (state.activeAccount === idx ? ' active' : '');
    const initial = acc.user.charAt(0).toUpperCase();
    li.innerHTML = `
      <div class="account-avatar">${escapeHtml(initial)}</div>
      <div class="account-info">
        <div class="account-mail">${escapeHtml(acc.user)}</div>
        <div class="account-status" id="status-${idx}"></div>
      </div>
    `;
    li.addEventListener('click', () => selectAccount(idx));
    list.appendChild(li);
  });
}

async function selectAccount(idx) {
  state.activeAccount = idx;
  state.activeMail = null;
  renderAccounts();
  resetMailView();

  const acc = state.accounts[idx];
  $('mailListTitle').textContent = acc.user;
  $('mailList').innerHTML = '<li class="empty"><span class="loader"></span> Đang kết nối IMAP...</li>';
  $('mailStatus').textContent = '';
  setStatus(idx, 'connecting...', '');

  try {
    const r = await fetch('/api/inbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: acc.user, pass: acc.pass, limit: 50 })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Failed');

    state.messages = data.messages;
    renderMailList();
    setStatus(idx, `${data.messages.length} mail`, 'success');
    $('mailStatus').textContent = `${data.messages.length} mail`;
    $('refreshBtn').disabled = false;
  } catch (err) {
    $('mailList').innerHTML = `<li class="empty" style="color:var(--danger)">Lỗi: ${escapeHtml(err.message)}</li>`;
    setStatus(idx, 'lỗi đăng nhập', 'error');
    $('refreshBtn').disabled = true;
  }
}

function setStatus(idx, text, cls) {
  const el = $(`status-${idx}`);
  if (!el) return;
  el.textContent = text;
  el.className = 'account-status' + (cls ? ' ' + cls : '');
}

function renderMailList() {
  const list = $('mailList');
  if (state.messages.length === 0) {
    list.innerHTML = '<li class="empty">Hộp thư trống</li>';
    return;
  }
  list.innerHTML = '';
  state.messages.forEach((m) => {
    const li = document.createElement('li');
    li.className = 'mail-item' + (m.seen ? '' : ' unseen') + (state.activeMail === m.uid ? ' active' : '');
    li.innerHTML = `
      <div class="mail-from">
        <span class="mail-from-name">${escapeHtml(extractName(m.from))}</span>
        <span class="mail-date">${formatDate(m.date)}</span>
      </div>
      <div class="mail-subject">${escapeHtml(m.subject)}</div>
    `;
    li.addEventListener('click', () => openMail(m.uid));
    list.appendChild(li);
  });
}

async function openMail(uid) {
  state.activeMail = uid;
  renderMailList();
  const acc = state.accounts[state.activeAccount];
  $('mailSubject').textContent = 'Đang tải...';
  $('mailMeta').classList.remove('show');
  $('mailBody').innerHTML = '<p class="empty"><span class="loader"></span> Đang tải nội dung...</p>';

  try {
    const r = await fetch('/api/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: acc.user, pass: acc.pass, uid })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Failed');

    $('mailSubject').textContent = data.subject;

    const meta = $('mailMeta');
    meta.classList.add('show');
    meta.innerHTML = `
      <div class="mail-meta-row"><span class="mail-meta-label">Từ:</span><span class="mail-meta-value">${escapeHtml(data.from)}</span></div>
      <div class="mail-meta-row"><span class="mail-meta-label">Đến:</span><span class="mail-meta-value">${escapeHtml(data.to)}</span></div>
      <div class="mail-meta-row"><span class="mail-meta-label">Ngày:</span><span class="mail-meta-value">${formatDateFull(data.date)}</span></div>
    `;

    const body = $('mailBody');
    body.innerHTML = '';

    if (data.html) {
      // Render HTML trong iframe sandbox để an toàn
      const iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-same-origin');
      body.appendChild(iframe);
      const doc = iframe.contentDocument;
      doc.open();
      doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>body{font-family:-apple-system,sans-serif;color:#18181b;margin:0;padding:0;font-size:14px;line-height:1.6}img{max-width:100%;height:auto}a{color:#2563eb}</style></head><body>${data.html}</body></html>`);
      doc.close();
      // Auto resize iframe theo content
      iframe.onload = () => {
        try {
          iframe.style.height = (doc.body.scrollHeight + 40) + 'px';
        } catch (e) {}
      };
    } else if (data.text) {
      const pre = document.createElement('pre');
      pre.textContent = data.text;
      body.appendChild(pre);
    } else {
      body.innerHTML = '<p class="empty">(Mail không có nội dung)</p>';
    }

    if (data.attachments && data.attachments.length) {
      const att = document.createElement('div');
      att.className = 'attachments';
      att.innerHTML = `<div class="attachments-title">Đính kèm (${data.attachments.length})</div>` +
        data.attachments.map(a => `<span class="attachment-item">${escapeHtml(a.filename || 'file')} · ${formatSize(a.size)}</span>`).join('');
      body.appendChild(att);
    }

  } catch (err) {
    $('mailSubject').textContent = 'Lỗi';
    $('mailBody').innerHTML = `<p class="empty" style="color:var(--danger)">${escapeHtml(err.message)}</p>`;
  }
}

$('refreshBtn').addEventListener('click', () => {
  if (state.activeAccount !== null) selectAccount(state.activeAccount);
});

function resetMailList() {
  $('mailListTitle').textContent = 'Inbox';
  $('mailList').innerHTML = '<li class="empty">Chọn 1 tài khoản ở bên trái để đọc mail</li>';
  $('mailStatus').textContent = '';
  $('refreshBtn').disabled = true;
}

function resetMailView() {
  $('mailSubject').textContent = 'Nội dung';
  $('mailMeta').classList.remove('show');
  $('mailMeta').innerHTML = '';
  $('mailBody').innerHTML = '<p class="empty">Chọn 1 mail để xem nội dung</p>';
}

// ===== Utils =====
function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function extractName(from) {
  if (!from) return '(không rõ)';
  const m = from.match(/^(.*?)\s*<.+>$/);
  if (m && m[1]) return m[1].replace(/^"|"$/g, '').trim() || from;
  return from;
}

function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  const now = new Date();
  const sameDay = dt.toDateString() === now.toDateString();
  if (sameDay) return dt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const sameYear = dt.getFullYear() === now.getFullYear();
  if (sameYear) return dt.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  return dt.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function formatDateFull(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('vi-VN');
}

function formatSize(b) {
  if (!b) return '';
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1024 / 1024).toFixed(1) + ' MB';
}
