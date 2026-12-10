import { describe, expect, it } from 'vitest';
import { validModelFile } from './model.js';

describe('fixed model asset allowlist', () => {
  it('accepts only official manifest/shard basenames, never URL/path traversal', () => {
    expect(validModelFile('model.json')).toBe(true);
    expect(validModelFile('group1-shard1of5')).toBe(true);
    for (const file of ['../../.env', 'https://example.com/video', 'video.mp4', 'group2-shard1of5', 'model.json?token=secret', 'group1-shard0of5']) expect(validModelFile(file)).toBe(false);
  });
});
