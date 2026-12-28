// Prosty licznik nieudanych prób trzymany w pamięci procesu.
function createLimiter({ max, windowMs }) {
  const entries = new Map();

  const current = key => {
    const entry = entries.get(key);
    if (entry && entry.resetAt <= Date.now()) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };

  setInterval(() => [...entries.keys()].forEach(current), windowMs).unref();

  return {
    isBlocked: key => (current(key)?.count || 0) >= max,
    hit(key) {
      const entry = current(key);
      if (entry) entry.count += 1;
      else entries.set(key, { count: 1, resetAt: Date.now() + windowMs });
    },
    reset: key => entries.delete(key)
  };
}

module.exports = createLimiter;
