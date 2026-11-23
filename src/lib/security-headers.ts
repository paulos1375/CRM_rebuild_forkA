/**
 * Headers sent with every response (security audit, finding 4). Vercel already adds HSTS, and
 * the app sets noindex itself. A full Content-Security-Policy needs a nonce for the inline
 * scripts Next.js emits, so for now the policy only forbids framing.
 */
export const securityHeaders: { key: string; value: string }[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];
