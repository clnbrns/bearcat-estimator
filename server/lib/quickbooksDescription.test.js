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
