export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
