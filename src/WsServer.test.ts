import { randomBytes } from 'node:crypto';
import { connect } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WsServer } from './WsServer.ts';

describe('WsServer', () => {
  const PORT = 18_090;
  const uncaught = vi.fn<(error: Error) => void>();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    process.on('uncaughtException', uncaught);
  });

  afterEach(() => {
    process.off('uncaughtException', uncaught);
  });

  it('goes on after an invalid frame', async () => {
    WsServer.create(PORT);

    await new Promise<void>((resolve) => {
      const socket = connect(PORT, 'localhost', () => {
        socket.write(
          [
            'GET / HTTP/1.1',
            'Host: localhost',
            'Connection: Upgrade',
            'Upgrade: websocket',
            'Sec-WebSocket-Version: 13',
            `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`,
            '\r\n',
          ].join('\r\n'),
        );
      });
      socket.once('data', () => socket.write(Buffer.from([0xff, 0xff])));
      socket.once('close', () => resolve());
    });

    expect(uncaught).not.toHaveBeenCalled();
  });
});
