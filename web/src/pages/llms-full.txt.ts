import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { PANELS, SCORE_LINE } from '../data/evidence';
import { GET_STARTED_FAQ } from '../data/faqs';
import { GET as summary } from './llms.txt';

// llms-full.txt: llms.txt plus the page copy an agent would otherwise scrape, from the same data.
export const GET: APIRoute = async (ctx) => {
  const head = await (await summary(ctx)).text();
  const caps = (await getCollection('capabilities')).sort((a, b) => a.data.order - b.data.order);
  const md = [
    head.trimEnd(),
    '## Capabilities',
    ...caps.map(({ data: c }) => [
      `### ${c.title} (${c.status === 'opt-in' ? `opt-in: ${c.flag}` : 'on by default'})`,
      c.intro,
      'What it uses:', ...c.uses.map((u) => `- ${u}`),
      'Where it stops:', ...c.stops.map((s) => `- ${s}`),
      `Score: ${c.evidence ? SCORE_LINE[c.evidence] : c.evidenceNote}`,
    ].join('\n')),
    '## Scored runs',
    ...PANELS.map((p) => `### ${p.title}\nWhat changed: ${p.changed}\nThe catch: ${p.caveat}\nSource: ${p.source}`),
    '## Questions about getting started',
    ...GET_STARTED_FAQ.map((q) => `### ${q.q}\n${q.a}`),
  ].join('\n\n');
  return new Response(`${md}\n`, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
