import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HookServer } from './HookServer.ts';

const SECRET = 'secret';

describe('HookServer', () => {
  let hookHandler: ReturnType<typeof vi.fn<(repos: string) => void>>;
  let hookServer: HookServer;
  let url: string;

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    hookHandler = vi.fn<(repos: string) => void>();
    hookServer = HookServer.create(
      { path: '/webhook', port: 0, secret: SECRET },
      ['portfolio'],
    ).onHook(hookHandler);
    url = `http://localhost:${await hookServer.ready}/webhook`;
  });

  afterEach(async () => {
    await hookServer.close();
  });

  async function send(
    payload: unknown,
    {
      event = 'push',
      secret = SECRET,
      target = url,
    }: { event?: string; secret?: string; target?: string } = {},
  ): Promise<number> {
    const body = JSON.stringify(payload);
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await fetch(target, {
      body,
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': event,
        'X-Hub-Signature-256': `sha256=${signature}`,
      },
      method: 'POST',
    });
    return response.status;
  }

  function push(name: string, branch: string, defaultBranch = 'main') {
    return {
      ref: `refs/heads/${branch}`,
      repository: { default_branch: defaultBranch, name },
    };
  }

  it('builds on a push to the default branch', async () => {
    expect(await send(push('portfolio', 'main'))).toBe(200);
    expect(await send(push('portfolio', 'master', 'master'))).toBe(200);
    expect(hookHandler.mock.calls).toEqual([['portfolio'], ['portfolio']]);
  });

  it('ignores other branches, repositories and events', async () => {
    expect(await send(push('portfolio', 'feature'))).toBe(200);
    expect(await send(push('unknown', 'main'))).toBe(200);
    expect(await send(push('portfolio', 'main'), { event: 'ping' })).toBe(200);
    expect(hookHandler).not.toHaveBeenCalled();
  });

  it('rejects an invalid signature', async () => {
    expect(await send(push('portfolio', 'main'), { secret: 'wrong' })).toBe(
      401,
    );
    expect(hookHandler).not.toHaveBeenCalled();
  });

  it('answers 404 outside of the webhook path', async () => {
    expect(
      await send(push('portfolio', 'main'), {
        target: url.replace('/webhook', '/other'),
      }),
    ).toBe(404);
    expect(hookHandler).not.toHaveBeenCalled();
  });
});
