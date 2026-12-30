# Changelog

## 0.12.0 - 2026-12-30

- 配布記述子 v3 を追加しました。サンドボックスの内でも外でも動く拡張を `execution: "optional"` と記録します。設定の `unsandboxed: 'optional'` から生成し、これまでの `SETTINGS_MISMATCH` での拒否をやめました。
- `optional` は作品の実行方式を決めません。ホストは作品に記録された方式を保ちます。
- `ExtensionDistribution` 型に `ExtensionDistributionV3` が加わります。`execution` は3つの値を取り、v3 の `runtime` は省略できます。v1・v2 の形式と、これまでの設定から生成される記述子は変わりません。
- v3 の配布を始める前に、利用ホストの reader を更新してください。未対応の reader は `UNSUPPORTED_DESCRIPTOR` で止まります。
- 切り戻しは `@kubohiroya/turbowarp-extension-manifest@0.11.0` に固定。

## 0.11.0 - 2026-12-30

- ビルドの最後に `extension-package.json` を書く Vite プラグイン `extensionDistributionPlugin` を、新しい入口 `./distribution-plugin` に追加しました。既存の入口はこれまでどおり Node 専用の機能を使いません。
- `createExtensionDistribution` が設定のうち記述子に書く項目だけを読むようにしました。`docsURI` がない拡張、base64 でないアイコン、ほかの設定項目を持つ拡張からも生成できます。`unsandboxed` は真偽値のほか `'required'`・`'not-needed'` を受け付け、`'optional'` は拒否します。生成される記述子の形式と、`parseExtensionBuildSettings`・`assertDistributionSettings` の検査は変わりません。
- 設定に誤りがあるときの `createExtensionDistribution` の診断コードは、`INVALID_BUILD_SETTINGS` から `SETTINGS_MISMATCH` または `INVALID_DESCRIPTOR` に変わります。
- 切り戻しは `@kubohiroya/turbowarp-extension-manifest@0.10.2` に固定。

## 0.10.2 - 2026-12-14

- Node.js 22.18.0 以降で使えるようにした（`engines.node` を `^22.18.0 || >=24` に広げ、CI に Node.js 22.18.0 のジョブを追加）。API と実行時の動作は変わらない。切り戻しは `@kubohiroya/turbowarp-extension-manifest@0.10.1` に固定。

## 0.10.0 - 2026-11-30

- 配布記述子 v2 に、作品内で必要な拡張 ID と実行能力を記録する `runtime` 宣言を追加しました。公開成果物と package.json の宣言を照合できます。
- 実行条件を宣言しない場合は従来どおり v1 を生成します。v2 の配布を始める前に、利用ホストの reader を更新してください。

## 0.9.1 - 2026-11-28

- DistributionError の constructor と code を従来の string に戻し、sb3-toolchain など利用側の独自診断コードの型互換性を修正。既知の診断コード一覧 DistributionErrorCode と実行時の挙動は維持します。

## 0.9.0 - 2026-11-28

- 配布descriptorの生成、実バイト列のサイズ・SHA-256照合、package/静的設定との整合検証を追加。
- API manifest v1/v2のreaderを既存writerの検証に接続し、不正な構造・重複・参照を拒否。writer出力は維持。
- npm・Release・repo・localの共通fixture、Node/browser再生テスト、診断と切り戻しの文書を追加。

- 過去のrelease overlayを指す固定gitHead/x-turbowarp-sourceを削除。公開元はtagとTrusted Publishingのprovenanceで確認します。

## 0.8.0 - 2026-11-25

- 標準 TypeScript ソースビルドの固定プロファイルと JSON 設定の共有検証を追加しました。

## 0.6.0 - 2026-11-21

- デバイス・リソース利用宣言の型、検証、JSON Schemaと共通の表示語彙を追加しました。
- 未宣言・空配列・条件付き利用・通信方向・許可要求だけの経路を区別します。既存のブロック用manifest v1/v2は変更しません。

## 0.4.0

- 現在のmainに統合済みのmanifest契約をファミリー全体の依存収束に合わせて公開する。

## 0.3.1

- Export `ExtensionManifestBlockMetadata`, the version 2 metadata of one block as `blockMetadata`
  carries it. The block type models those fields as optional, since a version 1 block has none of
  them, so a caller building the map otherwise had to write
  `Required<Pick<ExtensionManifestBlock, ...>>` itself. `blockMetadata` itself stays typed as
  `unknown` per opcode: the metadata usually arrives from a JSON import, which TypeScript widens to
  `string`, and every field is validated at run time regardless.


## 0.3.0

- Add extension API manifest format version 2, which carries the metadata a server-side compiler
  needs to lower a block: `resultType`, `effect`, `immutable`, `errors` and `server` per block, and
  `normalizesTo`, `staticLiteral`, `minimum` and `maximum` per argument. `createExtensionManifest`,
  `serializeExtensionManifest` and `extensionManifestPlugin` take `{formatVersion: 2}`; the default
  stays 1 and emits exactly what it emitted before, even when the block definitions already carry
  version 2 metadata.
- Export `EXTENSION_MANIFEST_FORMAT_VERSIONS`, `EXTENSION_MANIFEST_RESULT_TYPES` and
  `EXTENSION_MANIFEST_EFFECTS`. The `effect` vocabulary is the one `turbowarp-http-server`'s compiler
  manifest reader accepts, so a version 2 manifest this package emits is one that reader can parse.
  Three repositories had each narrowed `effect` to a different local subset, and one had added a
  value (`state`) no reader accepts; this replaces all four with one vocabulary.
- Require all five block metadata fields together at version 2. A block carrying only some of them
  produces a manifest the compiler rejects wholesale, so it is refused at generation time instead.
- Add `state` to the `effect` vocabulary, for a block that mutates extension-held data scoped to a
  target. None of the other values describe it: `storage-*` means persistent storage and
  `pure`/`immutable` mean no mutation. `turbowarp-structured-data` was already emitting it.
- Accept the optional extension-level `pathSegmentType` and `dataReferenceType` at version 2, placed
  between `id` and `blocks`. With these and `state` in place, everything
  `turbowarp-structured-data` had put in its own format version 3 fits in version 2.
- Add `jsonText` and `yamlText` to the `resultType` vocabulary, for a string whose content is
  serialized JSON or YAML. `turbowarp-structured-data` was already emitting both, and plain `string`
  does not record the distinction.
- Accept version 2 block metadata through a `blockMetadata` option keyed by opcode, merged over each
  block definition. Block definitions are bundled into the extension JavaScript, so metadata placed
  there would ship to every project that loads the extension even though only the build reads it;
  this keeps it in a build-time file and leaves the bundle byte for byte unchanged.
- Rewrite the JSON Schema as a `oneOf` over version 1 and version 2.

Rollback: pin `@kubohiroya/turbowarp-extension-manifest@0.2.0`. Version 1 output is unchanged, so a
repository that never passes `formatVersion` is unaffected either way.

## 0.2.0

- Add reusable TurboWarp `getInfo()` block and extension info mapping helpers.

## 0.1.0

- Initial manifest builder package.
