const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

const DASH_PASS = process.env.DASHBOARD_PASSWORD || 'naaman2026';
const VAPI_KEY = process.env.VAPI_API_KEY;
const PHONE_NUMBER_ID = process.env.VAPI_PHONE_NUMBER_ID;

function requireAuth(req, res, next) {
  if (req.session && req.session.authed) return next();
  res.redirect('/dashboard/login');
}

router.get('/login', (req, res) => res.render('login', { error: null }));

router.post('/login', (req, res) => {
  if (req.body.password === DASH_PASS) {
    req.session.authed = true;
    return res.redirect('/dashboard');
  }
  res.render('login', { error: 'סיסמה שגויה' });
});

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/dashboard/login');
});

// Fetch calls from Vapi
async function fetchVapiCalls() {
  if (!VAPI_KEY) return [];
  try {
    const url = new URL('https://api.vapi.ai/call');
    if (PHONE_NUMBER_ID) url.searchParams.set('phoneNumberId', PHONE_NUMBER_ID);
    url.searchParams.set('limit', '100');
    const resp = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${VAPI_KEY}` }
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? data : (data.results || []);
  } catch (e) { console.error('Vapi fetch error:', e.message); return []; }
}

// Main dashboard - call logs
router.get('/', requireAuth, async (req, res) => {
  try {
    const calls = await fetchVapiCalls();
    // Get all notes from DB
    const db = getDb();
    const notesResult = await db.execute('SELECT * FROM call_notes');
    const notesMap = {};
    for (const row of notesResult.rows) {
      notesMap[row.vapi_call_id] = row;
    }
    res.render('calls', { calls, notesMap, page: 'calls' });
  } catch (e) {
    console.error(e);
    res.render('calls', { calls: [], notesMap: {}, page: 'calls' });
  }
});

// Call detail
router.get('/call/:id', requireAuth, async (req, res) => {
  try {
    const callId = req.params.id;
    // Fetch single call from Vapi
    const resp = await fetch(`https://api.vapi.ai/call/${callId}`, {
      headers: { Authorization: `Bearer ${VAPI_KEY}` }
    });
    const call = resp.ok ? await resp.json() : null;
    
    // Get notes from DB
    const db = getDb();
    const result = await db.execute({ sql: 'SELECT * FROM call_notes WHERE vapi_call_id = ?', args: [callId] });
    const note = result.rows[0] || null;
    
    res.render('call-detail', { call, note, page: 'calls' });
  } catch (e) {
    console.error(e);
    res.status(500).send('Error loading call');
  }
});

// Update call notes/status/malfunction
router.post('/call/:id/update', requireAuth, async (req, res) => {
  const callId = req.params.id;
  const { status, malfunction_type, notes } = req.body;
  const db = getDb();
  
  await db.execute({
    sql: `INSERT INTO call_notes (vapi_call_id, status, malfunction_type, notes, updated_at)
          VALUES (?, ?, ?, ?, datetime('now'))
          ON CONFLICT(vapi_call_id) DO UPDATE SET
            status = excluded.status,
            malfunction_type = excluded.malfunction_type,
            notes = excluded.notes,
            updated_at = datetime('now')`,
    args: [callId, status || 'new', malfunction_type || '', notes || '']
  });
  
  res.redirect(`/dashboard/call/${callId}`);
});

module.exports = router;
