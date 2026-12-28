const crypto = require('crypto');
const createLimiter = require('./limiter');

const COOKIE = 'mediflow_session';
const SESSION_MS = 8 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 12;

const ACCOUNTS = {
  doctor: { env: 'DOCTOR_PASSWORD', demo: 'lekarz123' },
  pharmacist: { env: 'PHARMACIST_PASSWORD', demo: 'farmaceuta123' },
  admin: { env: 'ADMIN_PASSWORD', demo: 'admin123' }
};

const sha256 = value => crypto.createHash('sha256').update(value).digest();

// Hasła demo działają tylko na własnym komputerze, serwer dostępny z sieci wymaga własnych.
function loadPasswords({ allowDemo }) {
  const passwords = new Map();
  for (const [role, { env, demo }] of Object.entries(ACCOUNTS)) {
    const value = process.env[env];
    if (!allowDemo && (!value || value === demo || value.length < MIN_PASSWORD_LENGTH)) {
      throw new Error(`${env} must be set to your own password (min. ${MIN_PASSWORD_LENGTH} characters)`);
    }
    passwords.set(role, sha256(value || demo));
  }
  return passwords;
}

function createAuth({ allowDemo, secureCookies }) {
  const passwords = loadPasswords({ allowDemo });
  const sessions = new Map();
  const attempts = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });

  setInterval(() => {
    for (const [token, session] of sessions) {
      if (session.expiresAt <= Date.now()) sessions.delete(token);
    }
  }, 60 * 60 * 1000).unref();

  const readToken = req => {
    const cookies = (req.headers.cookie || '').split(';').map(c => c.trim());
    const found = cookies.find(c => c.startsWith(`${COOKIE}=`));
    return found && found.slice(COOKIE.length + 1);
  };

  const getRole = req => {
    const session = sessions.get(readToken(req));
    return session && session.expiresAt > Date.now() ? session.role : null;
  };

  const cookieOptions = req => ({
    httpOnly: true,
    sameSite: 'strict',
    secure: secureCookies || req.secure,
    path: '/'
  });

  return {
    getRole,

    requireRole: (...roles) => (req, res, next) => {
      const role = getRole(req);
      if (!role) return res.status(401).json({ error: 'Login required' });
      if (!roles.includes(role)) return res.status(403).json({ error: 'Access denied' });
      next();
    },

    login(req, res) {
      const { role, password } = req.body;
      if (attempts.isBlocked(req.ip)) {
        return res.status(429).json({ error: 'Too many failed attempts, try again later' });
      }

      const expected = passwords.get(role);
      const valid = expected && typeof password === 'string'
        && crypto.timingSafeEqual(expected, sha256(password));
      if (!valid) {
        attempts.hit(req.ip);
        return res.status(401).json({ error: 'Invalid role or password' });
      }

      attempts.reset(req.ip);
      sessions.delete(readToken(req));
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, { role, expiresAt: Date.now() + SESSION_MS });
      res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
      res.json({ role });
    },

    logout(req, res) {
      sessions.delete(readToken(req));
      res.clearCookie(COOKIE, cookieOptions(req));
      res.json({ success: true });
    }
  };
}

module.exports = createAuth;
