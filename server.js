const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const app = express();
const ADMIN_PASSWORD = 'supersecret123'; // поменяй на свой
const KEYS_FILE = path.join(__dirname, 'keys.json');

// ==== CORS (чтобы расширение на chess.com могло стучаться) ====
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json());
app.use(express.static(__dirname)); // раздаём файлы из корня (index.html, admin.html, style.css, profile.html)

// ==== Загрузка ключей ====
let keys = [];
if (fs.existsSync(KEYS_FILE)) {
  try { keys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8')); } catch {}
}
function saveKeys() {
  fs.writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2));
}

// ==== Логин ====
app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (password === ADMIN_PASSWORD) return res.json({ ok: true });
  return res.status(403).json({ error: 'Неверный пароль' });
});

// ==== Создать ключ ====
app.post('/api/admin/create', (req, res) => {
  const { password, days } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Неверный пароль' });

  const key = crypto.randomBytes(8).toString('hex').toUpperCase();
  const now = Date.now();
  const expires = now + days * 24 * 60 * 60 * 1000;
  keys.push({ key, days, created_at: now, expires_at: expires });
  saveKeys();

  return res.json({ key, days, expires_at: expires });
});

// ==== Список ключей ====
app.post('/api/admin/list', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Неверный пароль' });
  return res.json(keys);
});

// ==== Проверка ключа (для расширения и профиля) ====
app.post('/api/check', (req, res) => {
  const { key } = req.body || {};
  const row = keys.find(k => k.key === key);
  if (!row) return res.status(404).json({ error: 'Ключ не найден' });
  if (row.expires_at < Date.now()) return res.status(403).json({ error: 'Ключ истёк' });
  return res.json({ ok: true, days: row.days, expires_at: row.expires_at });
});

// ==== Скачивание файла (только по валидному ключу) ====
app.get('/api/download', (req, res) => {
  const key = req.query.key;
  const row = keys.find(k => k.key === key);
  if (!row || row.expires_at < Date.now()) return res.status(403).send('Доступ запрещён');

  const filePath = path.join(__dirname, 'files', 'elophantom.zip');
  if (!fs.existsSync(filePath)) return res.status(404).send('Файл не найден');
  return res.download(filePath, 'EloPhantom.zip');
});

// ==== Главная = index.html (вход в админку) ====
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const PORT = 8082;
app.listen(PORT, () => {
  console.log(`EloPhantom Admin: http://localhost:${PORT}`);
  console.log(`Пароль админа: ${ADMIN_PASSWORD}`);
});