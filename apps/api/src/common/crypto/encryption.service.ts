import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';
import { ConfigService } from '@nestjs/config';

const scryptAsync = promisify(scrypt);

@Injectable()
export class EncryptionService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly key: Buffer;

  constructor(private readonly configService: ConfigService) {
    const encryptionKey = configService.get<string>('ENCRYPTION_KEY');
    if (!encryptionKey || encryptionKey.length !== 32) {
      throw new Error('ENCRYPTION_KEY must be exactly 32 characters');
    }
    this.key = Buffer.from(encryptionKey, 'utf8');
  }

  async encrypt(plaintext: string): Promise<{ encrypted: string; iv: string; authTag: string }> {
    const iv = randomBytes(16);
    const cipher = createCipheriv(this.algorithm, this.key, iv);

    const encrypted1 = cipher.update(plaintext, 'utf8', 'hex');
    const encrypted2 = cipher.final('hex');
    const encrypted = encrypted1 + encrypted2;
    const authTag = cipher.getAuthTag().toString('hex');

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag,
    };
  }

  async decrypt(encryptedData: { encrypted: string; iv: string; authTag: string }): Promise<string> {
    const { encrypted, iv, authTag } = encryptedData;
    const decipher = createDecipheriv(this.algorithm, this.key, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    const decrypted1 = decipher.update(encrypted, 'hex', 'utf8');
    const decrypted2 = decipher.final('utf8');
    return decrypted1 + decrypted2;
  }

  async encryptCredentials(
    credentials: Record<string, unknown>,
  ): Promise<{ encryptedData: string; iv: string; authTag: string }> {
    const plaintext = JSON.stringify(credentials);
    const { encrypted, iv, authTag } = await this.encrypt(plaintext);

    return {
      encryptedData: encrypted,
      iv,
      authTag,
    };
  }

  async decryptCredentials(
    encryptedData: string,
    iv: string,
    authTag: string,
  ): Promise<Record<string, unknown>> {
    const plaintext = await this.decrypt({
      encrypted: encryptedData,
      iv,
      authTag,
    });

    return JSON.parse(plaintext);
  }
}