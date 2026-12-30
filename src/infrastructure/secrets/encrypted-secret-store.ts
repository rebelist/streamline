import type { SecretStore } from '../../application/ports';
import type { SourceName } from '../../shared/metrics';
import type { Db } from '../sqlite/database';

/** The part of Electron's `safeStorage` that is used. Its key lives in the macOS Keychain. */
export interface Encryptor {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

/** Keeps tokens in the database as ciphertext only. */
export class EncryptedSecretStore implements SecretStore {
  constructor(
    private readonly db: Db,
    private readonly encryptor: Encryptor,
  ) {}

  isAvailable(): boolean {
    return this.encryptor.isEncryptionAvailable();
  }

  has(name: SourceName): boolean {
    return this.db.prepare('SELECT 1 FROM secrets WHERE name = ?').get(name) !== undefined;
  }

  get(name: SourceName): string | null {
    const row = this.db
      .prepare<[string], { ciphertext: Buffer }>('SELECT ciphertext FROM secrets WHERE name = ?')
      .get(name);
    if (!row) {
      return null;
    }
    try {
      return this.encryptor.decryptString(row.ciphertext);
    } catch {
      throw new Error('The stored token could not be read from the Keychain. Enter it again in Settings.');
    }
  }

  set(name: SourceName, value: string): void {
    if (!this.isAvailable()) {
      throw new Error('macOS Keychain encryption is not available, so the token was not saved.');
    }
    this.db
      .prepare('INSERT OR REPLACE INTO secrets (name, ciphertext) VALUES (?, ?)')
      .run(name, this.encryptor.encryptString(value));
  }

  delete(name: SourceName): void {
    this.db.prepare('DELETE FROM secrets WHERE name = ?').run(name);
  }
}
