import { Client } from 'ssh2';
import { SSHConfig } from './interfaces';
import { bold } from './utils/colors';

const MAX_LINE_LENGTH = 500;

export enum BuildMode {
  Clean = 'clean',
  Update = 'update',
}

export class Builder {
  private completeHandler = (() => {}) as () => void;
  private errorHandler = (() => {}) as (error: Error) => void;
  private logHandler = (() => {}) as (log: string) => void;

  static create(config: SSHConfig): Builder {
    return new Builder(config);
  }

  constructor(private readonly config: SSHConfig) {}

  build(repos: string, mode: BuildMode): void {
    const service = repos.replace(/-/g, '').toLowerCase();
    const compose = 'cd /home/ubuntu/docker && docker compose';
    // The service's image built again from its repository, then only its container recreated.
    const steps: { name: string; command: string }[] = [
      {
        name: 'Build image',
        command: `${compose} build ${mode === BuildMode.Clean ? '--no-cache ' : ''}${service}`,
      },
      {
        name: 'Recreate container',
        command: `${compose} up -d --no-build ${service}`,
      },
    ];

    if (mode === BuildMode.Clean) {
      steps.push({ name: 'Clean', command: 'docker system prune -f' });
    }

    const ssh = new Client();
    let lineData = ' ';

    const processData = (data: string | Buffer) => {
      if (data instanceof Buffer) {
        data = data.toString('utf8');
      }
      lineData += data;

      if (!/\r\n?|\n/.test(data)) {
        return;
      }
      if (lineData.length <= MAX_LINE_LENGTH) {
        this.logHandler(lineData);
      }
      lineData = ' ';
    };

    let promise = Promise.resolve() as Promise<void>;

    ssh
      .on('ready', () => {
        steps.forEach(({ name, command }, index) => {
          promise = promise.then(
            async () =>
              new Promise<void>((resolve, reject) => {
                this.logHandler(`\n${bold(`[${index + 1}] ${name}`)}\n\n`);

                ssh.exec(command, (error, stream) => {
                  if (error) {
                    reject(error);
                    return;
                  }
                  stream
                    .on('close', (code: number) => {
                      if (code !== 0) {
                        reject(new Error(`Non-zero exit code: ${code}`));
                      } else {
                        resolve();
                      }
                    })
                    .on('data', processData)
                    .stderr.on('data', processData);
                });
              })
          );
        });

        promise
          .then(() => this.completeHandler())
          .catch((error) => this.errorHandler(error))
          .finally(() => ssh.end());
      })
      // A refused login or a lost connection ends the build, not the server.
      .on('error', (error) => this.errorHandler(error))
      .connect(this.config);
  }

  onComplete(completeHandler: () => void): Builder {
    this.completeHandler = completeHandler;
    return this;
  }

  onError(errorHandler: (error: Error) => void): Builder {
    this.errorHandler = errorHandler;
    return this;
  }

  onLog(logHandler: (log: string) => void): Builder {
    this.logHandler = logHandler;
    return this;
  }
}
