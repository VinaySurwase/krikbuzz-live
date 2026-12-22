import { describe, it, expect } from 'vitest';
import { bucketOf, pointsFor, isOpen } from '../src/cricket/predict.js';
import { hashPassword, verifyPassword } from '../src/password.js';

describe('predictions', () => {
  it('buckets runs', () => {
    expect([0, 5, 6, 10, 11, 30].map(bucketOf)).toEqual(['0-5', '0-5', '6-10', '6-10', '11+', '11+']);
  });
  it('scores 10 exact, 3 adjacent, 0 otherwise', () => {
    expect(pointsFor('0-5', '0-5')).toBe(10);
    expect(pointsFor('0-5', '6-10')).toBe(3);
    expect(pointsFor('11+', '6-10')).toBe(3);
    expect(pointsFor('6-10', '11+')).toBe(3);
    expect(pointsFor('0-5', '11+')).toBe(0);
    expect(pointsFor('11+', '0-5')).toBe(0);
  });
  it('locks an over once its first delivery exists', () => {
    const last = { innings: 1, over: 3 };
    expect(isOpen(last, { innings: 1, over: 4 })).toBe(true);
    expect(isOpen(last, { innings: 1, over: 3 })).toBe(false);
    expect(isOpen(last, { innings: 1, over: 1 })).toBe(false);
    expect(isOpen(last, { innings: 2, over: 0 })).toBe(true);
    expect(isOpen({ innings: 2, over: 0 }, { innings: 1, over: 9 })).toBe(false);
    expect(isOpen(null, { innings: 1, over: 0 })).toBe(true);
  });
});

describe('passwords', () => {
  it('verifies the right password, rejects the wrong one, and salts', async () => {
    const h1 = await hashPassword('password123');
    const h2 = await hashPassword('password123');
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('password123', h1)).toBe(true);
    expect(await verifyPassword('wrong-pass', h1)).toBe(false);
  });
});