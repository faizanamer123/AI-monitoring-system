/**
 * Plain copy -> HTML with command-line flags and file names set as code, so "--hands" never
 * breaks across a line and reads as something to type. Escapes everything first.
 */
const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function rich(text: string): string {
  const safe = text.replace(/[&<>"']/g, (c) => ESCAPE[c]);
  return safe.replace(
    /(^|[\s(])(--[a-z][\w-]*|(?:\.\.\/)?[\w./-]+\.(?:py|db|csv|yaml|pt)\b|\.\.\/results\/runs\/)/g,
    (_, pre, token) => `${pre}<code>${token}</code>`,
  );
}
