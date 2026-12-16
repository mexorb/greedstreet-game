import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: [
    '@storybook/addon-links',
    '@storybook/addon-essentials',
    '@storybook/addon-interactions',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },
  staticDirs: ['../public'],
  viteFinal: async (config) => {
    return {
      ...config,
      resolve: {
        ...config.resolve,
        alias: {
          ...config.resolve?.alias,
          '@greedstreet/shared': '/packages/shared/src',
          '@greedstreet/game-engine': '/packages/game-engine/src',
          '@greedstreet/rules-engine': '/packages/rules-engine/src',
          '@greedstreet/networking': '/packages/networking/src',
          '@greedstreet/modding': '/packages/modding/src',
          '@greedstreet/ui-components': '/packages/ui-components/src',
        },
      },
    };
  },
};

export default config;