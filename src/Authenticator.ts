import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

import { MAX_AUTHENTICATION_TENTATIVES_BY_IP } from './constants.ts';

export class Authenticator {
  readonly #banIP: (ip: string) => void;
  readonly #passwordHash: Buffer;
  readonly #tentatives = new Map<string, number>();
  readonly #tokenIPMap = new Map<string, string>();

  constructor(banIP: (ip: string) => void, password: string) {
    this.#banIP = banIP;
    this.#passwordHash = hash(password);
  }

  static create(banIP: (ip: string) => void, password: string): Authenticator {
    return new Authenticator(banIP, password);
  }

  authenticate(password: string, ip: string): string | undefined {
    // Hashes have the same length, which timingSafeEqual requires
    if (timingSafeEqual(hash(password), this.#passwordHash)) {
      const token = randomUUID();

      this.#tokenIPMap.set(token, ip);
      this.#tentatives.delete(ip);
      return token;
    }

    const tentatives = (this.#tentatives.get(ip) ?? 0) + 1;

    if (tentatives >= MAX_AUTHENTICATION_TENTATIVES_BY_IP) {
      this.#banIP(ip);
      this.#tentatives.delete(ip);
    } else {
      this.#tentatives.set(ip, tentatives);
    }
    return undefined;
  }

  isAuthenticated(ip: string, token: string | undefined): boolean {
    return token !== undefined && this.#tokenIPMap.get(token) === ip;
  }
}

function hash(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
