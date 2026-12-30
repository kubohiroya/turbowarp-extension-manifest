// SPDX-License-Identifier: MPL-2.0
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {API_MANIFEST, DISTRIBUTION_DESCRIPTOR, createExtensionDistribution} from './distribution.js';

export interface ExtensionDistributionPluginOptions {
  /** The contents of package.json. */
  packageMetadata: unknown;
  /** The extension's own settings. See `createExtensionDistribution` for the fields it reads. */
  settings: unknown;
  /** The extension's file in the output directory. Needed only when the build writes several scripts. */
  fileName?: string;
}

export interface ExtensionDistributionPlugin {
  name: 'extension-distribution-descriptor';
  apply: 'build';
  writeBundle: {
    order: 'post';
    sequential: true;
    handler(output: {dir?: string | undefined}, written: Readonly<Record<string, {type: 'chunk' | 'asset'}>>): Promise<void>;
  };
}

/**
 * Write `extension-package.json` next to the extension and its API manifest.
 *
 * It records the hashes of both, so it reads them back after every other plugin has finished with
 * them. A build without the API manifest fails: `extensionManifestPlugin` writes that one.
 */
export function extensionDistributionPlugin(options: ExtensionDistributionPluginOptions): ExtensionDistributionPlugin {
  return {
    name: 'extension-distribution-descriptor',
    apply: 'build',
    writeBundle: {
      order: 'post',
      sequential: true,
      async handler({dir}, written) {
        if (dir === undefined) throw new Error('The extension distribution needs an output directory.');
        const file = options.fileName ?? onlyScript(written);
        for (const required of [file, API_MANIFEST]) {
          if (!Object.hasOwn(written, required)) throw new Error(`The extension distribution needs ${required}, but the build did not write it.`);
        }
        const [bytes, api] = await Promise.all([readFile(path.join(dir, file)), readFile(path.join(dir, API_MANIFEST))]);
        const descriptor = await createExtensionDistribution(options.packageMetadata, options.settings, {file, bytes}, api);
        await writeFile(path.join(dir, DISTRIBUTION_DESCRIPTOR), `${JSON.stringify(descriptor)}\n`);
      }
    }
  };
}

function onlyScript(written: Readonly<Record<string, {type: 'chunk' | 'asset'}>>): string {
  const scripts = Object.keys(written).filter(file => written[file]?.type === 'chunk');
  if (scripts.length !== 1 || scripts[0] === undefined) {
    throw new Error(`The extension distribution needs one script, but the build wrote ${scripts.length}. Name it in "fileName".`);
  }
  return scripts[0];
}
