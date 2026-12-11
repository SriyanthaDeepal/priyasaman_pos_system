import { createCipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptReceivingNumber, validMerchantQr } from './mobile-payments.js';

describe('assigned mobile payment details', () => {
  it('decrypts only authenticated bank numbers for the correct business', () => {
    const key = randomBytes(32).toString('hex');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
    cipher.setAAD(Buffer.from('business-one'));
    const encrypted = Buffer.concat([cipher.update('000012345678'), cipher.final()]);
    const envelope = ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
    expect(decryptReceivingNumber(envelope, 'business-one', key)).toBe('000012345678');
    expect(decryptReceivingNumber(envelope, 'other-business', key)).toBeNull();
    expect(decryptReceivingNumber(envelope, 'business-one', 'bad-key')).toBeNull();
  });
  it('rejects non-PNG, oversized and malformed QR assets', () => {
    expect(validMerchantQr('https://example.com/qr.png')).toBe(false);
    expect(validMerchantQr('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(validMerchantQr('data:image/png;base64,AAAA')).toBe(false);
    expect(validMerchantQr('data:image/png;base64,' + 'A'.repeat(45000))).toBe(false);
  });
});
