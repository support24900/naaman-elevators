require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const { initDb } = require('./db/database');
const dashboard = require('./routes/dashboard');

let dbReady = false;
async function ensureDb(req, res, next) {
  if (!dbReady) {
    try { await initDb(); dbReady = true; } catch (err) {
      console.error('DB init failed:', err.message);
      return res.status(500).json({ error: 'Database connection failed' });
    }
  }
  next();
}

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(session({
  secret: process.env.SESSION_SECRET || 'naaman-elevators-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 },
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => res.redirect('/dashboard'));
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/dashboard', ensureDb, dashboard);

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, async () => {
    console.log(`Naaman Elevators running on port ${PORT}`);
    try { await initDb(); dbReady = true; } catch (e) { console.error(e.message); }
  });
}

module.exports = app;
