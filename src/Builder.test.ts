import { describe, expect, it } from 'vitest';

import { BuildMode, getBuildSteps } from './Builder.ts';

describe('getBuildSteps', () => {
  it('rebuilds the image then recreates the container', () => {
    expect(getBuildSteps('build-manager', BuildMode.Update)).toEqual([
      {
        command: 'cd /home/ubuntu/docker && docker compose build buildmanager',
        name: 'Build image',
      },
      {
        command:
          'cd /home/ubuntu/docker && docker compose up -d --no-build buildmanager',
        name: 'Recreate container',
      },
    ]);
  });

  it('builds without cache and cleans in clean mode', () => {
    const steps = getBuildSteps('portfolio', BuildMode.Clean);

    expect(steps.map(({ command }) => command)).toEqual([
      'cd /home/ubuntu/docker && docker compose build --no-cache portfolio',
      'cd /home/ubuntu/docker && docker compose up -d --no-build portfolio',
      'docker system prune -f',
    ]);
  });
});
