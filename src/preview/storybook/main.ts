import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StorybookConfig } from '@storybook/react-vite'
import type { InlineConfig } from 'vite'

const config: StorybookConfig = {
  framework: {
    name: dirname(fileURLToPath(import.meta.resolve('@storybook/react-vite/package.json'))),
    options: { builder: { configLoader: 'native' } },
  },
  stories: ['*.stories.tsx'],
  addons: [],
  core: { disableTelemetry: true, disableProjectJson: true },
  viteFinal: (config: InlineConfig): InlineConfig => ({
    ...config,
    base: '/QuillKit/preview/',
    esbuild: { jsx: 'automatic', target: 'es2022' },
    build: { ...config.build, target: 'es2022', sourcemap: false },
  }),
}
export default config
