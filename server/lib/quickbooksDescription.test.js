import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = new URL('../../data/voice_corpus.json', import.meta.url);
const SAMPLE = 'Provide and install a test-only turf scope with compacted base and silica sand infill.';

describe('voice corpus persistence', () => {
  let dir, mod, baseBefore;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'corpus-'));
    process.env.DATA_DIR = dir;
    baseBefore = await readFile(BASE, 'utf8');
    mod = await import('./quickbooksDescription.js');
  });
  afterAll(async () => {
    delete process.env.DATA_DIR;
    await rm(dir, { recursive: true, force: true });
  });

  it('writes taught examples under DATA_DIR and leaves the shipped corpus alone', async () => {
    const count = JSON.parse(baseBefore).examples.length;
    const r = await mod.appendToCorpus(SAMPLE, { estimate_id: 'est_test' });
    expect(r).toEqual({ added: true, total: count + 1 });
    const saved = JSON.parse(await readFile(path.join(dir, 'voice_corpus_taught.json'), 'utf8'));
    expect(saved.examples).toEqual([SAMPLE]);
    expect(await readFile(BASE, 'utf8')).toBe(baseBefore);
    expect((await mod.loadExamples())[0]).toBe(SAMPLE);
  });

  it('rejects duplicates', async () => {
    expect((await mod.appendToCorpus(SAMPLE)).added).toBe(false);
  });

  it('refuses to overwrite a corrupt taught file', async () => {
    const file = path.join(dir, 'voice_corpus_taught.json');
    await writeFile(file, '{broken');
    await expect(mod.appendToCorpus(`${SAMPLE} Second.`)).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('{broken');
  });
});

describe('prompt by audience', () => {
  const estimate = {
    input: { product_name: 'Sierra Blend' },
    lines: [{ label: 'Turf install', qty: 1500, unit: 'SF', price: 9999 }],
  };
  const intake = { customer_name: 'Test Customer', project_type: 'Residential', total_sf: 1500 };
  const corpus = ['Provide and install EXAMPLE-ONE turf.', 'Provide and install EXAMPLE-TWO turf.'];
  let buildPrompt;
  beforeAll(async () => {
    ({ buildPrompt } = await import('./quickbooksDescription.js'));
  });

  it('keeps the QuickBooks prompt and its examples by default', () => {
    const p = buildPrompt(estimate, intake, corpus);
    expect(p.system).toContain('QuickBooks line-item descriptions');
    expect(p.user).toContain('EXAMPLE-ONE');
    expect(p.exampleCount).toBe(2);
  });

  it('gives the proposal a plain-language prompt with no QuickBooks examples', () => {
    const p = buildPrompt(estimate, intake, corpus, 'proposal');
    expect(p.system).toContain('The reader is the customer');
    expect(p.system).not.toContain('QuickBooks');
    expect(p.user).not.toContain('EXAMPLE-ONE');
    expect(p.user).toContain('Sierra Blend');
    expect(p.exampleCount).toBe(0);
  });

  it('never passes prices to either prompt', () => {
    for (const style of ['quickbooks', 'proposal']) {
      expect(buildPrompt(estimate, intake, corpus, style).user).not.toContain('9999');
    }
  });
});
