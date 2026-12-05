import { Client } from 'ssh2';

import { type SSHConfig } from './interfaces/SSHConfig.ts';
import { bold } from './utils/colors.ts';

const MAX_LINE_LENGTH = 500;

export const BuildMode = {
  Clean: 'clean',
  Update: 'update',
} as const;

export type BuildMode = (typeof BuildMode)[keyof typeof BuildMode];

type BuildStep = { command: string; name: string };

export class Builder {
  readonly #config: SSHConfig;
  constructor(config: SSHConfig) {
    this.#config = config;
  }
  static create(config: SSHConfig): Builder {
    return new Builder(config);
  }
  build(repos: string, mode: BuildMode): void {
    const steps = getBuildSteps(repos, mode);
    const ssh = new Client();
    let lineData = ' ';

    const processData = (data: Buffer | string) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      lineData += text;

      if (!/\r\n?|\n/.test(text)) {
        return;
      }
      if (lineData.length <= MAX_LINE_LENGTH) {
        void this.#logHandler(lineData);
      }
      lineData = ' ';
    };

    const runStep = async ({ command, name }: BuildStep, index: number) => {
      await this.#logHandler(`\n${bold(`[${index + 1}] ${name}`)}\n\n`);

      return new Promise<void>((resolve, reject) => {
        ssh.exec(command, (error, stream) => {
          if (error) {
            reject(error);
            return;
          }
          stream
            .on('close', (code: number) => {
              if (code === 0) {
                resolve();
              } else {
                reject(new Error(`Non-zero exit code: ${code}`));
              }
            })
            .on('data', processData)
            .stderr.on('data', processData);
        });
      });
    };

    const { host, password, user } = this.#config;

    ssh
      .on('ready', () => {
        void (async () => {
          try {
            for (const [index, step] of steps.entries()) {
              await runStep(step, index);
            }
            await this.#completeHandler();
          } catch (error) {
            await this.#errorHandler(error as Error);
          } finally {
            ssh.end();
          }
        })();
      })
      // A refused login or a lost connection ends the build, not the server.
      .on('error', (error) => {
        void this.#errorHandler(error);
      })
      .connect({ host, password, username: user });
  }

  onComplete(completeHandler: () => Promise<void> | void): this {
    this.#completeHandler = completeHandler;
    return this;
  }

  onError(errorHandler: (error: Error) => Promise<void> | void): this {
    this.#errorHandler = errorHandler;
    return this;
  }

  onLog(logHandler: (log: string) => Promise<void> | void): this {
    this.#logHandler = logHandler;
    return this;
  }

  #completeHandler: () => Promise<void> | void = () => undefined;

  #errorHandler: (error: Error) => Promise<void> | void = () => undefined;

  #logHandler: (log: string) => Promise<void> | void = () => undefined;
}

/**
 * The service's image built again from its repository, then only its
 * container recreated.
 */
export function getBuildSteps(repos: string, mode: BuildMode): BuildStep[] {
  const service = repos.replace(/-/g, '').toLowerCase();
  const compose = 'cd /home/ubuntu/docker && docker compose';
  const steps = [
    {
      command: `${compose} build ${mode === BuildMode.Clean ? '--no-cache ' : ''}${service}`,
      name: 'Build image',
    },
    {
      command: `${compose} up -d --no-build ${service}`,
      name: 'Recreate container',
    },
  ];

  if (mode === BuildMode.Clean) {
    steps.push({ command: 'docker system prune -f', name: 'Clean' });
  }
  return steps;
}
