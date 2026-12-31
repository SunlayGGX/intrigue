// The desktop process and its preload script, one file each.
import { builtinModules } from 'node:module';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  resolve: { conditions: ['node'], alias: { 'hunspell-asm': 'hunspell-asm/dist/cjs/index.js', 'emscripten-wasm-loader': 'emscripten-wasm-loader/dist/cjs/index.js' } }, // their other builds cannot be bundled
  build: {
    outDir: 'dist-main', target: 'node24', minify: false, ssr: true,
    rollupOptions: {
      input: { main: 'src/main/main.ts', preload: 'src/main/preload.ts' },
      external: ['electron', 'bufferutil', 'utf-8-validate', ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
      output: { format: 'cjs', entryFileNames: '[name].cjs' },
    },
  },
  ssr: { noExternal: true },
});
