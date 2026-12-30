import {describe, expect, expectTypeOf, it} from 'vitest';
import {Ajv2020} from 'ajv/dist/2020.js';
import schema from '../schemas/extension-package.schema.json' with {type: 'json'};
import resourceSchema from '../schemas/resource-declaration.schema.json' with {type: 'json'};
import {DistributionError, assertDistributionApi, parseExtensionDistribution} from '../src/distribution.js';

const artifact = {size: 12, sha256: '1'.repeat(64)};
const distribution = {
  formatVersion: 1, id: 'sample', package: '@third-party/sample', version: '1.4.0',
  name: 'Sample', description: 'Example extension', license: 'MPL-2.0', execution: 'sandboxed',
  resources: {schemaVersion: 1, resources: []},
  bundle: {...artifact, file: 'sample.js'}, api: {...artifact, file: 'extension-manifest.json'}
};
const runtime = {dependencies: ['otherExtension'], capabilities: ['camera']};
const distributionV2 = {...distribution, formatVersion: 2, runtime};

describe('distribution metadata', () => {
  it('keeps downstream diagnostic codes supported by the public error types', () => {
    expectTypeOf(DistributionError).constructorParameters.toEqualTypeOf<[string, string, ErrorOptions?]>();
    expectTypeOf<DistributionError['code']>().toEqualTypeOf<string>();
  });

  it('reads the same static contract in npm and Release directories', () => {
    expect(parseExtensionDistribution(JSON.parse(JSON.stringify(distribution)))).toEqual(distribution);
    expect(() => assertDistributionApi(parseExtensionDistribution(distribution),
      {id: 'sample', formatVersion: 1, blocks: [], menus: []})).not.toThrow();
  });

  it('reads and snapshots explicit runtime declarations in version 2', () => {
    const dependencies = [...runtime.dependencies];
    const result = parseExtensionDistribution({...distributionV2, runtime: {...runtime, dependencies}});
    dependencies.push('mutated');
    expect(result).toEqual(distributionV2);
    expect(result.formatVersion).toBe(2);
    if (result.formatVersion !== 2) throw new Error('Expected a version 2 descriptor');
    expect(Object.isFrozen(result.runtime.dependencies)).toBe(true);
    expect(Object.isFrozen(result.runtime.capabilities)).toBe(true);
    expect(Object.isFrozen(result.runtime)).toBe(true);
  });

  it.each([
    ['unknown version', {formatVersion: 0}, 'UNSUPPORTED_DESCRIPTOR'],
    ['escaping filename', {bundle: {...artifact, file: '../sample.js'}}, 'INVALID_DESCRIPTOR'],
    ['ambiguous filename', {bundle: {...artifact, file: 'other%2fsample.js'}}, 'INVALID_DESCRIPTOR'],
    ['unbounded number', {bundle: {...artifact, file: 'sample.js', size: Infinity}}, 'INVALID_DESCRIPTOR'],
    ['mutable npm version', {version: 'latest'}, 'INVALID_DESCRIPTOR'],
    ['missing resource declaration', {resources: undefined}, 'INVALID_RESOURCES'],
    ['unknown execution mode', {execution: 'trusted'}, 'INVALID_DESCRIPTOR'],
  ])('rejects %s', (_label, patch, code) => {
    expect(() => parseExtensionDistribution({...distribution, ...patch})).toThrow(expect.objectContaining({code}));
  });

  it('publishes a JSON Schema which agrees on valid and invalid distribution paths', () => {
    const ajv = new Ajv2020({strict: true, strictRequired: false});
    const validate = ajv.addSchema(resourceSchema).compile(schema);
    expect(validate(distribution)).toBe(true);
    expect(validate({...distribution, bundle: {...artifact, file: '../sample.js'}})).toBe(false);
  });

  it('validates runtime presence and values consistently in the schema and reader', () => {
    const ajv = new Ajv2020({strict: true, strictRequired: false});
    const validate = ajv.addSchema(resourceSchema).compile(schema);
    expect(validate(distributionV2)).toBe(true);
    expect(validate({...distributionV2, runtime: {dependencies: [], capabilities: []}})).toBe(true);
    const {runtime: _runtime, ...withoutRuntime} = distributionV2;
    const invalid = [
      [withoutRuntime, 'INVALID_RUNTIME'],
      [{...distribution, runtime}, 'INVALID_DESCRIPTOR'],
      [{...distributionV2, formatVersion: 4}, 'UNSUPPORTED_DESCRIPTOR'],
      ...[null, {capabilities: []}, {dependencies: []}, {...runtime, unexpected: true},
        {...runtime, dependencies: ['otherExtension', 'otherExtension']},
        {...runtime, dependencies: ['@example/some-extension']},
        {...runtime, capabilities: ['0camera']},
        {...runtime, capabilities: ['c'.repeat(65)]},
        {...runtime, capabilities: Array.from({length: 65}, (_, index) => 'cap' + index)}
      ].map(runtime => [{...distributionV2, runtime}, 'INVALID_RUNTIME'])
    ] as const;
    for (const [descriptor, code] of invalid) {
      expect(validate(descriptor)).toBe(false);
      expect(() => parseExtensionDistribution(descriptor)).toThrow(expect.objectContaining({code}));
    }
  });

  it('records an extension that runs both ways in version 3 only, in the schema and the reader', () => {
    const ajv = new Ajv2020({strict: true, strictRequired: false});
    const validate = ajv.addSchema(resourceSchema).compile(schema);
    const optional = {...distribution, formatVersion: 3, execution: 'optional'};
    for (const descriptor of [optional, {...optional, runtime}]) {
      expect(validate(descriptor)).toBe(true);
      expect(parseExtensionDistribution(descriptor)).toEqual(descriptor);
    }
    for (const [descriptor, code] of [
      [{...distribution, execution: 'optional'}, 'INVALID_DESCRIPTOR'],
      [{...distributionV2, execution: 'optional'}, 'INVALID_DESCRIPTOR'],
      [{...optional, execution: 'sandboxed'}, 'INVALID_DESCRIPTOR'],
      [{...optional, execution: 'unsandboxed'}, 'INVALID_DESCRIPTOR'],
      [{...optional, runtime: null}, 'INVALID_RUNTIME']
    ] as const) {
      expect(validate(descriptor)).toBe(false);
      expect(() => parseExtensionDistribution(descriptor)).toThrow(expect.objectContaining({code}));
    }
  });

  it('rejects a manifest belonging to another extension', () => {
    expect(() => assertDistributionApi(parseExtensionDistribution(distribution),
      {id: 'other', formatVersion: 1, blocks: []})).toThrow(expect.objectContaining({code: 'API_MISMATCH'}));
  });
});
