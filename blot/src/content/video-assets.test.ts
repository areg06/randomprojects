import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../public/video/blot-guide.json';
import script from '../../video/narration.json';
const asset = (name: string) => new URL(`../../public/video/${name}`, import.meta.url);
function seconds(text: string) { return text.split(':').reduce((sum, value) => sum * 60 + Number(value), 0); }

describe('the published Armenian video lesson', () => {
  it('ships a complete, downloadable MP4 with fast-start metadata and a local poster', () => {
    const path = asset(manifest.video);
    const size = statSync(path).size;
    expect(size).toBeGreaterThan(1_000_000);
    expect(size).toBeLessThan(95 * 1024 * 1024);
    const buffer = readFileSync(path);
    expect(buffer.subarray(4, 8).toString()).toBe('ftyp');
    const atoms = []; let offset = 0;
    while (offset + 8 <= buffer.length) {
      const type = buffer.subarray(offset + 4, offset + 8).toString();
      let length = buffer.readUInt32BE(offset);
      if (length === 1) length = Number(buffer.readBigUInt64BE(offset + 8));
      if (length === 0) length = buffer.length - offset;
      expect(length, `invalid ${type} atom`).toBeGreaterThanOrEqual(8);
      expect(offset + length).toBeLessThanOrEqual(buffer.length);
      atoms.push(type); offset += length;
    }
    expect(atoms).toContain('moov'); expect(atoms).toContain('mdat');
    expect(atoms.indexOf('moov')).toBeLessThan(atoms.indexOf('mdat'));
    expect(statSync(asset(manifest.poster)).size).toBeGreaterThan(10_000);
  });
  it('keeps all sixteen authored chapters and their transcript in playback order', () => {
    expect(manifest.version).toBe(1);
    expect(manifest.duration).toBeGreaterThan(500);
    expect(manifest.duration).toBeLessThan(600);
    expect(manifest.chapters).toHaveLength(16);
    expect(manifest.chapters.map(c => c.id)).toEqual(script.scenes.map(c => c.id));
    for (const [index, chapter] of manifest.chapters.entries()) {
      expect(chapter.end).toBeGreaterThan(chapter.start);
      expect(chapter.transcript).toBe(script.scenes[index].narration);
      expect(chapter.title).toMatch(/[Ա-Ֆա-ֆև]/u);
      expect(chapter.start).toBeGreaterThanOrEqual(index ? manifest.chapters[index - 1].end - 0.01 : 0);
      expect(chapter.end).toBeLessThanOrEqual(manifest.duration + 0.1);
    }
    expect(manifest.voiceDisclosure).toContain('սինթետիկ');
    expect(manifest.credits.voiceModel).toContain('Gor');
  });
  it('ships synchronized Armenian WebVTT captions throughout the narration', () => {
    const text = readFileSync(asset(manifest.captions), 'utf8');
    expect(text.startsWith('WEBVTT')).toBe(true);
    const cues = [...text.matchAll(/(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})\n([^\n]+)/g)];
    expect(cues.length).toBeGreaterThan(100);
    let last = 0;
    for (const [, start, end, caption] of cues) {
      expect(seconds(start)).toBeGreaterThanOrEqual(last - 0.01);
      expect(seconds(end)).toBeGreaterThan(seconds(start));
      expect(seconds(end)).toBeLessThanOrEqual(manifest.duration + 0.1);
      expect(caption).toMatch(/[Ա-Ֆա-ֆև]/u);
      last = seconds(end);
    }
    expect(last).toBeGreaterThan(manifest.duration - 5);
  });
});
