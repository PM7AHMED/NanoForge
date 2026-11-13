import { describe, expect, it } from 'vitest';

/** CLAUDE.md rule 3: the engine is pure TypeScript and never imports React or UI code. */
const sources = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const FORBIDDEN_PACKAGE =
  /from\s+['"](react|react-dom|react-router-dom|zustand|@react-three\/[^'"]+)(\/[^'"]*)?['"]/;
const FORBIDDEN_LOCAL = /from\s+['"](\.\.\/)+(components|features|app|store|workers)\//;

describe('src/engine purity', () => {
  const files = Object.entries(sources);

  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it('contains no .tsx files and no React, router, Zustand or UI imports', () => {
    const offenders = files
      .filter(([path, text]) => path.endsWith('.tsx') || FORBIDDEN_PACKAGE.test(text) || FORBIDDEN_LOCAL.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
