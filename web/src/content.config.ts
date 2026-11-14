import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * The six capability pages. Written by the content-writer (meta/RESEARCH.md is its fact
 * base), checked by the fact-verifier. Numbers do not live here: `evidence` names a key
 * in src/data/facts.ts and the page draws the chart from there.
 */
const qa = z.object({ q: z.string().min(8), a: z.string().min(20).max(520) });
const words = (max: number) => z.string().refine((s) => s.trim().split(/\s+/).length <= max, `at most ${max} words`);

const capabilities = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/capabilities' }),
  schema: z.object({
    order: z.number().int().min(1).max(6),
    /** short name for the selector and nav, e.g. "Posture" */
    short: z.string().max(24),
    /** card and section title, e.g. "Sitting, standing, walking" */
    title: z.string().max(48),
    /** one line for cards and the hub selector */
    tagline: words(18),
    status: z.enum(['default', 'opt-in']),
    /** the flag that turns it on, when opt-in */
    flag: z.string().regex(/^--[a-z-]+/).optional(),
    scored: z.enum(['scored', 'offline', 'not-scored']),
    /** key into facts.ts EVIDENCE, when scored */
    evidence: z.enum(['sit-stand', 'doors', 'phone', 'call']).optional(),
    /** which illustration heads the card and the page */
    motif: z.enum(['posture', 'sit-stand', 'doors', 'phone', 'call', 'desk']),
    seo: z.object({ title: z.string().max(60), description: z.string().min(120).max(160) }),
    hero: z.object({ h1: z.string().max(70), accent: z.string().max(40), lead: words(55) }),
    intro: words(45),
    uses: z.array(words(24)).min(2).max(5),
    stops: z.array(words(28)).min(2).max(5),
    steps: z.array(z.object({ title: z.string().max(40), text: words(45) })).min(2).max(5),
    evidenceNote: words(70),
    commands: z.array(z.object({ comment: z.string().max(80), cmd: z.string().max(140) })).min(1).max(4),
    related: z.array(z.string()).max(3),
    faq: z.array(qa).min(2).max(5),
  }),
});

export const collections = { capabilities };
