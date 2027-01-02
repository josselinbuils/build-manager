import { type RawData, WebSocket, WebSocketServer } from 'ws';

import { Logger } from './Logger.ts';

export const Command = {
  Build: 'build',
  Logs: 'logs',
} as const;

export const MessageType = {
  Command: 'command',
  Error: 'error',
  Logs: 'logs',
} as const;

export type MessageHandler = (
  message: WsMessage,
  sendMessage: WsSender,
  cookie: string | undefined,
  closeClient: () => void,
) => Promise<void> | void;

export type MessageType = (typeof MessageType)[keyof typeof MessageType];

export type WsMessage = {
  type: MessageType;
  value: unknown;
};

export type WsSender = (message: WsMessage) => Promise<void>;

export class WsServer {
  readonly #server: WebSocketServer;
  constructor(port: number) {
    this.#server = new WebSocketServer({ port }, () => {
      Logger.info(`WebSocket server is listening on port ${port}`);
    });

    this.#server.on('connection', (client, { headers }) => {
      Logger.info('New websocket connection');

      const closeClient = () => {
        client.close();
      };
      const sendMessage: WsSender = (message) => sendTo(client, message);

      // Such as an invalid frame, which would stop the process
      client.on('error', ({ message }) => {
        Logger.error(`Websocket error: ${message}`);
      });
      client.on('message', (rawData) => {
        void (async () => {
          try {
            const message = JSON.parse(toString(rawData)) as WsMessage;
            Logger.info(`Received message: ${message.type}`);
            await this.#messageHandler(
              message,
              sendMessage,
              headers.cookie,
              closeClient,
            );
          } catch (error) {
            Logger.error(String((error as Error).stack ?? error));
          }
        })();
      });
    });
  }

  static create(port: number): WsServer {
    return new WsServer(port);
  }

  onMessage(messageHandler: MessageHandler): this {
    this.#messageHandler = messageHandler;
    return this;
  }

  async send(message: WsMessage): Promise<void> {
    await Promise.all(
      [...this.#server.clients]
        .filter((client) => client.readyState === WebSocket.OPEN)
        .map((client) => sendTo(client, message)),
    );
  }

  #messageHandler: MessageHandler = () => undefined;
}

async function sendTo(client: WebSocket, message: WsMessage): Promise<void> {
  return new Promise((resolve) => {
    client.send(JSON.stringify(message), () => {
      resolve();
    });
  });
}

function toString(rawData: RawData): string {
  if (Array.isArray(rawData)) {
    return Buffer.concat(rawData).toString('utf8');
  }
  return Buffer.isBuffer(rawData)
    ? rawData.toString('utf8')
    : new TextDecoder().decode(rawData);
}
