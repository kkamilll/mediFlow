require('dotenv').config();
const { exec } = require('child_process');
const mongoose = require('mongoose');
const createApp = require('./app');

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/mediflow';

const isProduction = process.env.NODE_ENV === 'production';
const isLocal = ['127.0.0.1', '::1', 'localhost'].includes(HOST);

let app;
try {
  app = createApp({
    allowDemo: isLocal && !isProduction,
    secureCookies: isProduction,
    trustProxy: process.env.TRUST_PROXY === '1'
  });
} catch (err) {
  console.error(`❌ Configuration error: ${err.message}`);
  process.exit(1);
}

mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB (MediFlow)'))
  .catch(err => {
    console.error('❌ MongoDB Connection Error:', err.message);
    console.log('\n--- TROUBLESHOOTING ---');
    console.log('1. Make sure MongoDB service is running.');
    console.log('2. Check if your connection string in .env is correct.');
    console.log('3. If using local MongoDB, try: mongodb://127.0.0.1:27017/mediflow');
  });

app.listen(PORT, HOST, () => {
  const url = `http://${isLocal ? 'localhost' : HOST}:${PORT}`;
  console.log(`\n🚀 MEDIFLOW SYSTEM READY!`);
  console.log(`🌍 URL: ${url}`);
  console.log(`----------------------------------`);

  if (isLocal && !isProduction && !process.env.NO_AUTO_OPEN) {
    const startCmd = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    exec(`${startCmd} ${url}`, () => {});
  }
});
