import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {
  assertDistributionPackage, assertDistributionSettings, createExtensionDistribution, verifyExtensionDistribution
} from '../src/distribution.js';
import {extensionDistributionPlugin} from '../src/distribution-plugin.js';
import distribution from './fixtures/distribution/dist/extension-package.json' with {type: 'json'};
import pkg from './fixtures/distribution/package.json' with {type: 'json'};
import settings from './fixtures/distribution/src/extension-config.json' with {type: 'json'};
import bundleSource from './fixtures/distribution/dist/sample.js?raw';
import apiSource from './fixtures/distribution/dist/extension-manifest.json?raw';

const encode = (text: string) => new TextEncoder().encode(text);
const bundle = {file: 'sample.js', bytes: encode(bundleSource)};
const generate = (value: unknown) => createExtensionDistribution(pkg, value, bundle, encode(apiSource));

describe('settings of an extension outside the fixed build profile', () => {
  const {docsURI: _docsURI, ...withoutDocs} = settings;

  it.each([
    ['no documentation address', withoutDocs],
    ['an icon that is not base64', {...settings, blockIconURI: 'data:image/svg+xml,%3Csvg%2F%3E'}],
    ['settings of its own', {...settings, color1: '#8A55D7', descriptions: {ja: '説明'}}]
  ])('describes an extension with %s', async (_label, value) => {
    expect(await generate(value)).toEqual(distribution);
  });

  it.each([[true, 'unsandboxed'], ['required', 'unsandboxed'], [false, 'sandboxed'], ['not-needed', 'sandboxed']])(
    'records unsandboxed: %j as %s', async (unsandboxed, execution) => {
      expect(await generate({...settings, unsandboxed})).toMatchObject({execution});
    });

  it('records optional without choosing a mode for the project', async () => {
    const optional = await generate({...settings, unsandboxed: 'optional'});
    expect(optional).toEqual({...distribution, formatVersion: 3, execution: 'optional'});
    // The fixed build profile knows two modes, and neither of them is this one.
    for (const unsandboxed of [true, false, 'optional']) {
      expect(() => assertDistributionSettings(optional, {...settings, unsandboxed}))
        .toThrow(expect.objectContaining({code: 'SETTINGS_MISMATCH'}));
    }
    const runtime = {dependencies: [], capabilities: ['camera']};
    const declared = {...pkg, turbowarpExtension: {...pkg.turbowarpExtension, runtime}};
    const withRuntime = await createExtensionDistribution(
      declared, {...settings, unsandboxed: 'optional'}, bundle, encode(apiSource));
    expect(withRuntime).toMatchObject({formatVersion: 3, execution: 'optional', runtime});
    expect(() => assertDistributionPackage(withRuntime, pkg)).toThrow(expect.objectContaining({code: 'PACKAGE_MISMATCH'}));
    expect(() => assertDistributionPackage(optional, declared)).toThrow(expect.objectContaining({code: 'PACKAGE_MISMATCH'}));
  });

  it.each([undefined, 'true'])('does not choose a mode for unsandboxed: %j', async unsandboxed => {
    await expect(generate({...settings, unsandboxed})).rejects.toMatchObject({code: 'SETTINGS_MISMATCH'});
  });

  it.each([null, 'text', []])('rejects %j as settings', async value => {
    await expect(generate(value)).rejects.toMatchObject({code: 'SETTINGS_MISMATCH'});
  });

  it('still rejects a value it records', async () => {
    await expect(generate({...settings, name: ''})).rejects.toMatchObject({code: 'INVALID_DESCRIPTOR'});
  });
});

describe('extensionDistributionPlugin', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'extension-distribution-'));
    await writeFile(path.join(dir, 'sample.js'), bundleSource);
    await writeFile(path.join(dir, 'extension-manifest.json'), apiSource);
  });
  afterEach(() => rm(dir, {recursive: true, force: true}));
  const written = {'sample.js': {type: 'chunk'}, 'extension-manifest.json': {type: 'asset'}} as const;
  const {handler} = extensionDistributionPlugin({packageMetadata: pkg, settings}).writeBundle;
  const descriptor = () => readFile(path.join(dir, 'extension-package.json'), 'utf8');

  it('describes the files in the output directory', async () => {
    await handler({dir}, written);
    expect(JSON.parse(await descriptor())).toEqual(distribution);
  });

  it('hashes what is on the disk, also after another plugin changed it', async () => {
    const changed = `${bundleSource}\n// changed\n`;
    await writeFile(path.join(dir, 'sample.js'), changed);
    await handler({dir}, written);
    await verifyExtensionDistribution(JSON.parse(await descriptor()), {bundle: encode(changed), api: encode(apiSource)});
  });

  it('needs the API manifest from the same build', async () => {
    await expect(handler({dir}, {'sample.js': {type: 'chunk'}})).rejects.toThrow('needs extension-manifest.json');
    await expect(descriptor()).rejects.toThrow('ENOENT');
  });

  it('asks which of several scripts is the extension', async () => {
    const several = {...written, 'other.js': {type: 'chunk'}} as const;
    await expect(handler({dir}, several)).rejects.toThrow('Name it in "fileName"');
    await extensionDistributionPlugin({packageMetadata: pkg, settings, fileName: 'sample.js'}).writeBundle.handler({dir}, several);
    expect(JSON.parse(await descriptor())).toEqual(distribution);
  });

  it('needs an output directory', async () => {
    await expect(handler({}, written)).rejects.toThrow('output directory');
  });
});
