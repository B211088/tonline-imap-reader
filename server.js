const express = require('express');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// T-Online IMAP config
const IMAP_CONFIG = {
  host: 'secureimap.t-online.de',
  port: 993,
  secure: true
};

// Helper: tạo client IMAP
function createClient(user, pass) {
  return new ImapFlow({
    host: IMAP_CONFIG.host,
    port: IMAP_CONFIG.port,
    secure: IMAP_CONFIG.secure,
    auth: { user, pass },
    logger: false,
    tls: { rejectUnauthorized: false }
  });
}

// API: kiểm tra login + lấy danh sách mail
app.post('/api/inbox', async (req, res) => {
  const { user, pass, limit = 30 } = req.body;
  if (!user || !pass) return res.status(400).json({ error: 'Missing credentials' });

  const client = createClient(user, pass);
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    const messages = [];
    try {
      const mailbox = client.mailbox;
      const total = mailbox.exists;
      if (total === 0) {
        return res.json({ ok: true, total: 0, messages: [] });
      }
      const start = Math.max(1, total - limit + 1);
      const range = `${start}:${total}`;

      for await (const msg of client.fetch(range, { envelope: true, flags: true, uid: true, internalDate: true })) {
        messages.push({
          uid: msg.uid,
          seq: msg.seq,
          subject: msg.envelope?.subject || '(no subject)',
          from: msg.envelope?.from?.[0] ? `${msg.envelope.from[0].name || ''} <${msg.envelope.from[0].address}>`.trim() : '',
          date: msg.envelope?.date || msg.internalDate,
          seen: msg.flags?.has('\\Seen') || false
        });
      }
      messages.reverse();
    } finally {
      lock.release();
    }
    await client.logout();
    res.json({ ok: true, total: messages.length, messages });
  } catch (err) {
    try { await client.logout(); } catch (_) {}
    res.status(500).json({ error: err.message || 'IMAP error' });
  }
});

// API: đọc nội dung 1 mail theo uid
app.post('/api/message', async (req, res) => {
  const { user, pass, uid } = req.body;
  if (!user || !pass || !uid) return res.status(400).json({ error: 'Missing parameters' });

  const client = createClient(user, pass);
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    let parsed = null;
    try {
      const { content } = await client.download(String(uid), undefined, { uid: true });
      parsed = await simpleParser(content);
    } finally {
      lock.release();
    }
    await client.logout();

    res.json({
      ok: true,
      subject: parsed.subject || '(no subject)',
      from: parsed.from?.text || '',
      to: parsed.to?.text || '',
      date: parsed.date,
      html: parsed.html || null,
      text: parsed.text || '',
      attachments: (parsed.attachments || []).map(a => ({
        filename: a.filename,
        size: a.size,
        contentType: a.contentType
      }))
    });
  } catch (err) {
    try { await client.logout(); } catch (_) {}
    res.status(500).json({ error: err.message || 'IMAP error' });
  }
});

app.get('/health', (_, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`IMAP reader running on http://localhost:${PORT}`);
});
