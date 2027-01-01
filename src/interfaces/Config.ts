import { type HookConfig } from './HookConfig.ts';
import { type SSHConfig } from './SSHConfig.ts';

export type Config = {
  hook: HookConfig;
  repositories: string[];
  ssh: SSHConfig;
};
