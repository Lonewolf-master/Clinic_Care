// WHAT: Parses incoming cookies and serializes secure response cookies.
// COVERS: page authentication and CSRF protections
// USES: Node URI encoding
export function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return [part, ''];
    const key = part.slice(0, index);
    try { return [key, decodeURIComponent(part.slice(index + 1))]; }
    catch { return [key, '']; }
  }));
}
export function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path ?? '/'}`, 'HttpOnly', 'SameSite=Strict'];
  if (options.maxAge != null) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}
export function clearCookie(name, secure = false) {
  return serializeCookie(name, '', { maxAge: 0, secure });
}
