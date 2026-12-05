import { describe, expect, it } from 'vitest';
import { open, seal } from '../src/crypto/secret-box.js';

const key = Buffer.alloc(32, 7);

describe('secret-box (AES-256-GCM)', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const a = seal(key, '13.5 g/dL');
    expect(open(key, a)).toBe('13.5 g/dL');
    expect(seal(key, '13.5 g/dL')).not.toBe(a);
  });

  it('rejects a truncated authentication tag (no short-tag forgeries)', () => {
    const [v, iv, tag, data] = seal(key, 'secret').split('.');
    const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
    expect(() => open(key, [v, iv, short, data].join('.'))).toThrow('malformed secret');
  });

  it('rejects tampered ciphertext, a wrong key and malformed input', () => {
    const [v, iv, tag, data] = seal(key, 'secret').split('.');
    const flipped = Buffer.from(data, 'base64url'); flipped[0] ^= 1;
    expect(() => open(key, [v, iv, tag, flipped.toString('base64url')].join('.'))).toThrow();
    expect(() => open(Buffer.alloc(32, 8), [v, iv, tag, data].join('.'))).toThrow();
    expect(() => open(key, 'v1.only')).toThrow('malformed secret');
  });
});
