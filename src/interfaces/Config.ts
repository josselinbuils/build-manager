import { type HookConfig } from './HookConfig.ts';
import { type SSHConfig } from './SSHConfig.ts';

export type Config = {
  auth: {
    password: string;
  };
  hook: HookConfig;
  repositories: string[];
  ssh: SSHConfig;
};
