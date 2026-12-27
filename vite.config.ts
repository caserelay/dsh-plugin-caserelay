import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  builder: {
    async buildApp({ build, environments }) {
      await build(environments.client)
      await build(environments.host)
    },
  },
  environments: {
    host: {
      resolve: { noExternal: ['yaml'] },
      consumer: 'server',
      build: {
        target: 'es2022',
        // The client build already cleaned the shared dist directory.
        emptyOutDir: false,
        rolldownOptions: {
          input: 'src/host/index.ts',
          output: { format: 'es', entryFileNames: 'host.js' },
        },
      },
    },
    client: {
      build: {
        // Preserve the factory return across the generated CommonJS wrapper.
        minify: false,
        lib: {
          entry: 'src/client/index.tsx',
          formats: ['cjs'],
          fileName: () => 'client.js',
        },
        rolldownOptions: {
          external: [
            'react',
            'react/jsx-runtime',
            '@deepseek-ai/dsh-client-ui-primitives',
          ],
          output: {
            // Resolve external modules through Harness, sharing its React instance.
            banner:
              "window.__ModuleLoader__.load({id:'@caserelay/dsh-plugin-caserelay',factory(require){const module={exports:{}};const exports=module.exports;",
            footer: 'return module.exports;}});',
          },
        },
      },
    },
  },
})
