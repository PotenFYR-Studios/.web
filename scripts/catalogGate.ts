import { afterAll, afterEach } from 'bun:test';

// Bun exits successfully for an empty test file. Require the twelve baseline cases.
let completed = 0;
afterEach(() => { completed++; });
afterAll(() => {
  if (completed < 12) throw new Error('Incomplete catalog regression suite');
});
