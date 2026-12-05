/**
 * A printed log that grows at the top, shared by the landing's teaser and the dashboard's Right now.
 * The newest row prints in above the others, which move down one place each. In this rolling mode
 * ([data-rolling] on the list) every row sits at its own place (`--slot`), absolutely, and moves by
 * transform only: printing never moves the page's layout (no layout shift) and the rows below slide
 * rather than jump. A row may be held back (printed, but not yet shown) while the stage's chip flies
 * into its place, then let go.
 *
 * Rows are written as text only (labels come from data). Elements made here carry the list's own
 * scoping attributes (Astro's data-astro-cid-*), so a component's scoped styles reach them.
 */
import type { Line } from './log';

export interface PrinterOptions {
  /** rows kept: the rest slide out of sight and are removed */
  max: number;
  /** whether rows print with motion (false: they are simply put in place) */
  motion: () => boolean;
  /** how long the slide takes (ms), before rows past `max` are removed */
  slideMs?: number;
}

export class Printer {
  private rows: { key: string; li: HTMLElement }[] = [];
  private scope: string[];

  constructor(private list: HTMLElement, private opts: PrinterOptions) {
    this.scope = list.getAttributeNames().filter((a) => a.startsWith('data-astro-cid'));
  }

  /** the keys printed, newest first */
  get keys(): string[] { return this.rows.map((r) => r.key); }

  /** the element of a printed row */
  rowOf(key: string): HTMLElement | null { return this.rows.find((r) => r.key === key)?.li ?? null; }

  /** Put these lines in place at once, newest first, without motion. */
  reset(lines: Line[]) {
    this.list.dataset.rolling = '';
    const kept = lines.slice(0, this.opts.max);
    this.rows = kept.map((l) => ({ key: l.key, li: this.make(l) }));
    this.rows.forEach((r, i) => r.li.style.setProperty('--slot', String(i)));
    this.list.replaceChildren(...this.rows.map((r) => r.li));
  }

  /** Print these lines (newest first) above the others. `hold` keeps one of them unseen until
   *  release() is called for it. Returns the new rows' elements by key. */
  print(lines: Line[], hold: string | null = null): Map<string, HTMLElement> {
    const fresh = lines.filter((l) => !this.rows.some((r) => r.key === l.key));
    const made = new Map<string, HTMLElement>();
    if (!fresh.length) return made;
    const motion = this.opts.motion();
    const added = fresh.map((l) => {
      const li = this.make(l);
      li.classList.toggle('is-held', l.key === hold && motion);
      if (motion && l.key !== hold) li.classList.add('is-new');
      made.set(l.key, li);
      return { key: l.key, li };
    });
    this.rows = [...added, ...this.rows];
    // the new rows go in above the rest; everything below moves down by as many places
    this.list.prepend(...added.map((r) => r.li));
    this.rows.forEach((r, i) => r.li.style.setProperty('--slot', String(i)));
    const gone = this.rows.splice(this.opts.max);
    if (gone.length) {
      if (motion) window.setTimeout(() => { for (const r of gone) r.li.remove(); }, this.opts.slideMs ?? 420);
      else for (const r of gone) r.li.remove();
    }
    if (motion) window.setTimeout(() => { for (const [, li] of made) li.classList.remove('is-new'); }, 900);
    return made;
  }

  /** Show a row that was held back (the chip has landed on it). */
  release(key: string) {
    const li = this.rowOf(key);
    if (!li || !li.classList.contains('is-held')) return;
    li.classList.remove('is-held');
    li.classList.add('is-landed');
    window.setTimeout(() => li.classList.remove('is-landed'), 900);
  }

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
    const node = document.createElement(tag);
    node.className = cls;
    for (const a of this.scope) node.setAttribute(a, '');
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** One printed row: time, person, the log's words with their mark, and the length. */
  private make(l: Line): HTMLElement {
    const li = this.el('li', `lrow${l.moment ? ' is-moment' : ''}`);
    li.dataset.key = l.key;
    li.dataset.person = String(l.person);
    const what = this.el('span', 'lrow__w');
    const mark = this.el('i', `lrow__m ${l.mark}`);
    mark.setAttribute('aria-hidden', 'true');
    what.append(mark, document.createTextNode(l.words));
    li.append(this.el('span', 'lrow__t', l.time), this.el('span', 'lrow__p', `P${l.person}`), what, this.el('span', 'lrow__d', l.length));
    return li;
  }
}
