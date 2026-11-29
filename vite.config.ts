import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

/** ライセンス表記をビルド成果物と一緒に配布する。 */
function emitLicenseFiles(): Plugin {
  return {
    name: 'emit-license-files',
    apply: 'build',
    generateBundle() {
      for (const fileName of ['LICENSE', 'THIRD_PARTY_NOTICES.txt']) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName, 'utf8') });
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), emitLicenseFiles()],
});
