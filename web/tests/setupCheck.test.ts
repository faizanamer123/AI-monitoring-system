// Every flag the setup check recommends must exist in office_monitor.py's parse_args().
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { QUESTIONS, recommend, type Answers } from '../src/lib/setupCheck.ts';

const monitor = readFileSync(new URL('../../office_monitor.py', import.meta.url), 'utf8');
const accepted = new Set([...monitor.matchAll(/add_argument\("(--[a-z-]+)"/g)].map((m) => m[1]));
const zonesTool = readFileSync(new URL('../../mark_zones.py', import.meta.url), 'utf8');
const zoneFlags = new Set([...zonesTool.matchAll(/add_argument\("(--[a-z-]+)"/g)].map((m) => m[1]));

function* everyAnswer(): Generator<Answers> {
  const [s, g, t, d] = QUESTIONS.map((q) => q.options.map((o) => o.value));
  for (const source of s) for (const goal of g) for (const tradeoff of t) for (const display of d) yield { source, goal, tradeoff, display };
}

test('office_monitor.py flags were found', () => {
  for (const f of ['--video', '--zones', '--hands', '--show', '--skeleton-model', '--every', '--objects']) assert.ok(accepted.has(f), f);
});

test('all 256 answer paths produce only real flags', () => {
  let n = 0;
  for (const a of everyAnswer()) {
    const r = recommend(a);
    for (const step of r.steps) {
      const used = [...step.cmd.matchAll(/\s(--[a-z-]+)/g)].map((m) => m[1]);
      const known = step.cmd.includes('mark_zones.py') ? zoneFlags : step.cmd.includes('office_monitor.py') ? accepted : new Set<string>();
      for (const f of used) assert.ok(known.has(f), `${f} in "${step.cmd}" for ${JSON.stringify(a)}`);
    }
    assert.ok(r.flags.every((f) => f.why.length > 20), 'every flag has a reason');
    n++;
  }
  assert.equal(n, 256);
});

test('doors on a live camera add a mark_zones step for camera0 and --zones', () => {
  const r = recommend({ source: 'webcam', goal: 'doors', tradeoff: 'unsure', display: 'show' });
  assert.match(r.steps[0].cmd, /mark_zones\.py config\/zones\.yaml camera0 --camera 0/);
  assert.match(r.steps[1].cmd, /--zones config\/zones\.yaml/);
});

test('a live run with no window warns about Ctrl+C', () => {
  const r = recommend({ source: 'room', goal: 'posture', tradeoff: 'unsure', display: 'log' });
  assert.ok(r.caveats.some((c) => c.includes('Ctrl+C')));
  assert.doesNotMatch(r.steps.at(-2)!.cmd, /--show/);
});
