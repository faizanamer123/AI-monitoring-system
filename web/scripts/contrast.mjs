// WCAG 2.x contrast for colour pairs. Re-run after changing a token in DESIGN.md.
//   npm run contrast -- "#0f1b2a:#f5f7f9:4.5:text on bg" "#7a8899:#ffffff:3:control border"
// Each argument is  foreground:background[:required ratio[:name]]  (ratio defaults to 4.5).
// Exits 1 if any pair falls short.
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let failed = 0;
for (const arg of process.argv.slice(2)) {
  const [fg, bg, need = '4.5', name = ''] = arg.split(':');
  const r = ratio(fg, bg);
  const ok = r >= Number(need);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)}  need ${need}  ${fg} on ${bg}  ${name}`);
}
process.exit(failed ? 1 : 0);
