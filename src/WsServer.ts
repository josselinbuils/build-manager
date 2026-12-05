import { type RawData, WebSocket, WebSocketServer } from 'ws';

import { CODE_BAD_REQUEST, CODE_FORBIDDEN } from './constants.ts';
import { Logger } from './Logger.ts';

export const Command = {
  Build: 'build',
  Login: 'login',
  Logs: 'logs',
} as const;

export const MessageType = {
  AuthToken: 'authToken',
  Command: 'command',
  Error: 'error',
  Logs: 'logs',
  Success: 'success',
} as const;

export type MessageHandler = (
  message: WsMessage,
  sendMessage: WsSender,
  ip: string,
  closeClient: () => void,
) => Promise<void> | void;

export type MessageType = (typeof MessageType)[keyof typeof MessageType];

export type WsMessage = {
  type: MessageType;
  value: unknown;
};

export type WsSender = (message: WsMessage) => Promise<void>;

export class WsServer {
  readonly #bannedIPs = new Set<string>();
  readonly #server: WebSocketServer;
  constructor(port: number) {
    this.#server = new WebSocketServer({ port }, () => {
      Logger.info(`WebSocket server is listening on port ${port}`);
    });

    this.#server.on('connection', (client, { socket }) => {
      Logger.info('New websocket connection');

      const ip = socket.remoteAddress;
      const closeClient = () => {
        client.close();
      };
      const sendMessage: WsSender = (message) => sendTo(client, message);

      if (ip === undefined) {
        Logger.error('Unable to retrieve client ip, close connection');
        void sendMessage({
          type: MessageType.Error,
          value: { code: CODE_BAD_REQUEST, message: 'Ghostbuster 👻' },
        }).then(closeClient);
        return;
      }

      if (this.#bannedIPs.has(ip)) {
        Logger.error('Banned IP, close connection');
        void sendMessage({
          type: MessageType.Error,
          value: {
            code: CODE_FORBIDDEN,
            message: 'Banned IP, too many failed login attempts',
          },
        }).then(closeClient);
        return;
      }

      client.on('message', (rawData) => {
        void (async () => {
          try {
            const message = JSON.parse(toString(rawData)) as WsMessage;
            // The content is not logged: login commands hold the password
            Logger.info(`Received message: ${message.type}`);
            await this.#messageHandler(message, sendMessage, ip, closeClient);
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

  banIP = (ip: string): void => {
    this.#bannedIPs.add(ip);
  };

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
