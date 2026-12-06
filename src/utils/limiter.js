// Pembatas pekerjaan berat paralel agar CPU dan memori server kecil tidak kewalahan.
function createLimiter(max, maxQueue = 30) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    Promise.resolve().then(fn).then(resolve, reject).finally(() => { active--; next(); });
  };
  return {
    run(fn) {
      if (queue.length >= maxQueue) {
        const err = new Error('Server sedang sibuk memproses banyak file. Coba lagi beberapa saat lagi.');
        err.status = 503;
        return Promise.reject(err);
      }
      return new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); next(); });
    },
    get active() { return active; },
    get pending() { return queue.length; },
  };
}
module.exports = { createLimiter };
