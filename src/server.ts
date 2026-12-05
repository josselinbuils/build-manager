import { validate } from 'jsonschema';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { Authenticator } from './Authenticator.ts';
import { Builder, BuildMode } from './Builder.ts';
import configSchema from './config.schema.json' with { type: 'json' };
import { CODE_NOT_FOUND, CODE_UNAUTHORIZED, PORT_WS } from './constants.ts';
import { HookServer } from './HookServer.ts';
import { type Config } from './interfaces/Config.ts';
import { Logger, LogLevel } from './Logger.ts';
import { bold, green, red } from './utils/colors.ts';
import { hasOption } from './utils/hasOption.ts';
import { Command, MessageType, WsServer } from './WsServer.ts';

type CommandValue = {
  args: string[];
  authToken?: string;
  command: string;
};

type Log = {
  data: string;
  level: LogLevel;
  time: number;
};

Logger.info('Starts build manager server');

const rawConfig: unknown = JSON.parse(
  readFileSync(path.join(process.cwd(), 'config.json'), 'utf8'),
);
const config = validate(rawConfig, configSchema, { throwError: true })
  .instance as Config;

const { auth, hook, repositories, ssh } = config;
let logs: Log[] = [];
// Builds run one after the other
let buildQueue = Promise.resolve();

HookServer.create(hook, repositories).onHook((repos) => build(repos));

const wsServer = WsServer.create(PORT_WS);
const authenticator = Authenticator.create(wsServer.banIP, auth.password);

wsServer.onMessage(async ({ type, value }, sendMessage, ip, closeClient) => {
  if (type !== MessageType.Command) {
    return;
  }
  const { args, authToken, command } = value as CommandValue;

  switch (command) {
    case Command.Build: {
      const repos = args.find((arg) => !arg.startsWith('-'));

      if (!authenticator.isAuthenticated(ip, authToken)) {
        await sendMessage({
          type: MessageType.Error,
          value: {
            code: CODE_UNAUTHORIZED,
            message: 'Unauthorized, please login',
          },
        });
        closeClient();
        return;
      }

      if (repos === undefined || !repositories.includes(repos)) {
        await sendMessage({
          type: MessageType.Error,
          value: { code: CODE_NOT_FOUND, message: 'Unknown repository' },
        });
        closeClient();
        return;
      }

      const buildMode = hasOption(args, 'clean')
        ? BuildMode.Clean
        : BuildMode.Update;

      await build(repos, buildMode);
      closeClient();
      break;
    }

    case Command.Login: {
      const authTokenFromLogin = authenticator.authenticate(
        args.at(0) ?? '',
        ip,
      );

      if (authTokenFromLogin === undefined) {
        await sendMessage({
          type: MessageType.Error,
          value: { code: CODE_UNAUTHORIZED, message: 'Wrong password' },
        });
      } else {
        await sendMessage({
          type: MessageType.AuthToken,
          value: authTokenFromLogin,
        });
        await sendMessage({
          type: MessageType.Success,
          value: 'Login success',
        });
      }
      closeClient();
      break;
    }

    case Command.Logs:
      await sendMessage({ type: MessageType.Logs, value: logs });
      break;

    default:
      await sendMessage({
        type: MessageType.Error,
        value: { code: CODE_NOT_FOUND, message: 'Unknown command' },
      });
      closeClient();
  }
});

Logger.info('Build manager server successfully started');

async function build(
  repos: string,
  buildMode: BuildMode = BuildMode.Update,
): Promise<void> {
  const run = buildQueue.then(() => runBuild(repos, buildMode));
  buildQueue = run;
  return run;
}

async function dispatchLog(level: LogLevel, data: string): Promise<void> {
  const log = { data, level, time: Date.now() };
  console.log(log.data.replace(/[\n\r]$/, ''));
  logs.push(log);
  return wsServer.send({ type: MessageType.Logs, value: [log] });
}

async function runBuild(repos: string, buildMode: BuildMode): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();

  Logger.info(`Builds ${repos}`);
  logs = [];

  await dispatchLog(
    LogLevel.Info,
    `\
 _         _ _    _
| |__ _  _(_) |__| |  _ __  __ _ _ _  __ _ __ _ ___ _ _
| '_ \\ || | | / _\` | | '  \\/ _\` | ' \\/ _\` / _\` / -_) '_|
|_.__/\\_,_|_|_\\__,_| |_|_|_\\__,_|_||_\\__,_\\__, \\___|_|
                                          |___/
${bold(`⚙️ Builds ${repos}`)}`,
  );

  Builder.create(ssh)
    .onError(async (error) => {
      await dispatchLog(LogLevel.Error, red(error.message));
      await dispatchLog(LogLevel.Error, red('\n✘ Fail'));
      resolve();
    })
    .onComplete(async () => {
      await dispatchLog(LogLevel.Info, green('\n✔ Success'));
      resolve();
    })
    .onLog((log) => dispatchLog(LogLevel.Info, log))
    .build(repos, buildMode);

  return promise;
}
