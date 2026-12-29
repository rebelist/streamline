import type { Encryptor } from '../../src/infrastructure/secrets/encrypted-secret-store';

/** Stands in for Electron's safeStorage in tests. Reversible, and visibly not the plain text. */
export const fakeEncryptor: Encryptor = {
  isEncryptionAvailable: () => true,
  encryptString: (plainText) => Buffer.from(Buffer.from(plainText, 'utf8').map((byte) => byte ^ 0x5a)),
  decryptString: (encrypted) => Buffer.from(encrypted.map((byte) => byte ^ 0x5a)).toString('utf8'),
};
