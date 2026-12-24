// Rejects if the promise hasn't settled in time, so a dead connection ends in a message.
export function withTimeout(promise, ms, message = 'אין תשובה מהשרת. בדוק חיבור ונסה שוב.') {
  let t;
  const late = new Promise((_, reject) => { t = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(t));
}
