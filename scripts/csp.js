// Content-Security-Policy used for the built pages. Single source: vite.config.js
// injects it as a <meta> tag at build time and tests check its shape.
// frame-ancestors is not supported in <meta>, so it is not listed.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self'",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
