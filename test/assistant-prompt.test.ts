import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The assistant's instructions are pinned in api/assistant.ts. A made-up
// contact there is read out to real people as if it were real, so this test
// keeps placeholder phone numbers out of them.

const source = readFileSync(join(__dirname, '..', 'api', 'assistant.ts'), 'utf8');
const match = source.match(/const SYSTEM_PROMPT = `([\s\S]*?)`;/);

describe('assistant instructions', () => {
  it('are found in api/assistant.ts', () => {
    expect(match).not.toBeNull();
    expect(match![1].length).toBeGreaterThan(100);
  });

  it('hold no placeholder (555) phone number', () => {
    expect(match![1]).not.toMatch(/\b555[)\s.-]*\d{3}[\s.-]?\d{4}\b/);
    expect(match![1]).not.toMatch(/\b\d{3}[)\s.-]*555[\s.-]?\d{4}\b/);
  });

  it('hold no phone number other than 2-1-1 and 911', () => {
    const numbers = match![1].match(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g) ?? [];
    expect(numbers).toEqual([]);
  });

  it('send people to 2-1-1 for food help by phone', () => {
    expect(match![1]).toMatch(/2-1-1/);
  });
});
