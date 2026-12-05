import { createHmac, timingSafeEqual } from 'node:crypto';
import http, { type IncomingMessage } from 'node:http';
import { type AddressInfo } from 'node:net';

import {
  HOOK_DEFAULT_PATH,
  HOOK_DEFAULT_PORT,
  HOOK_MAX_PAYLOAD_BYTES,
} from './constants.ts';
import { type HookConfig } from './interfaces/HookConfig.ts';
import { Logger } from './Logger.ts';

type HookHandler = (repos: string) => Promise<void> | void;

type PushPayload = {
  ref?: string;
  repository?: { default_branch?: string; name?: string };
};

/**
 * Receives GitHub's push webhooks and calls the hook handler when a known
 * repository's default branch changes.
 */
export class HookServer {
  /** Resolves with the port once the server listens. */
  readonly ready: Promise<number>;
  readonly #config: HookConfig;
  readonly #repositories: string[];
  readonly #server: http.Server;
  constructor(config: HookConfig, repositories: string[]) {
    const { promise, resolve } = Promise.withResolvers<number>();

    this.#config = config;
    this.#repositories = repositories;
    this.#server = http.createServer((req, res) => {
      void this.#handleRequest(req).then((status) => {
        res
          .writeHead(status, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ ok: status === 200 }));
      });
    });
    this.#server.listen(config.port ?? HOOK_DEFAULT_PORT, () => {
      const { port } = this.#server.address() as AddressInfo;
      Logger.info(`Webhook server is listening on port ${port}`);
      resolve(port);
    });
    this.ready = promise;
  }

  static create(config: HookConfig, repositories: string[]): HookServer {
    return new HookServer(config, repositories);
  }

  async close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.#server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }

  onHook(hookHandler: HookHandler): this {
    this.#hookHandler = hookHandler;
    return this;
  }

  async #handleRequest(req: IncomingMessage): Promise<number> {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');

    if (
      req.method !== 'POST' ||
      pathname !== (this.#config.path ?? HOOK_DEFAULT_PATH)
    ) {
      return 404;
    }

    let body: Buffer;

    try {
      body = await readBody(req);
    } catch {
      return 413;
    }

    if (
      !isSignatureValid(
        body,
        req.headers['x-hub-signature-256'],
        this.#config.secret,
      )
    ) {
      Logger.error('Webhook rejected: invalid signature');
      return 401;
    }

    // Other events, like the ping sent when the webhook is created, are
    // acknowledged without doing anything.
    if (req.headers['x-github-event'] !== 'push') {
      return 200;
    }

    let payload: PushPayload;

    try {
      payload = JSON.parse(body.toString('utf8')) as PushPayload;
    } catch {
      return 400;
    }

    const { ref, repository } = payload;
    const repos = repository?.name;

    if (
      repos !== undefined &&
      repository?.default_branch !== undefined &&
      ref === `refs/heads/${repository.default_branch}` &&
      this.#repositories.includes(repos)
    ) {
      Logger.info(`Push on the default branch of ${repos}`);
      Promise.resolve(this.#hookHandler(repos)).catch((error: unknown) => {
        Logger.error(String((error as Error).stack ?? error));
      });
    }
    return 200;
  }

  #hookHandler: HookHandler = () => undefined;
}

function isSignatureValid(
  body: Buffer,
  signature: string | string[] | undefined,
  secret: string,
): boolean {
  if (typeof signature !== 'string') {
    return false;
  }
  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
  );
  const received = Buffer.from(signature);

  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;

    if (size > HOOK_MAX_PAYLOAD_BYTES) {
      req.destroy();
      throw new Error('Payload too large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
