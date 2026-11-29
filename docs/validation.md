# Validation record · 2026-11-29

This record describes evidence for the `0.6.0` Web workbench. It does
not claim that a physical UV-K10 Pro has been connected or that the complete
official firmware boots in a board emulator.

## Automated application checks

Executed from the repository with Node.js 24.22.3; CI uses Node.js 22:

```sh
npm ci
npm test
npm run check
npm run build
```

Result before publication: **342 tests passed, 0 failed, 0 cancelled, 0 skipped**.
Syntax, local-import and distribution checks passed for 115 source and distribution
files; the static build and `git diff --check` also passed. The previous `0.5.0` baseline passed 329
tests (`0.4.0`: 290; `0.3.0`: 215; `0.2.0`: 179). This release adds 13 event-flow
and compact-layout DOM cases, taking the inline-UI suite to 26 cases, and updates
the existing real-application cases for immediate select commits. The 23 local
record-editing cases and 3 real-application inline cases remain included.
The existing 75 font/resource, protocol-preflight, storage and application
regressions remain included. All browser/device peers in these automated tests
are synthetic.
CI repeats the commands above on the submitted commit; its result is available from the
[repository Actions page](https://github.com/guanzi008/uv-k10pro-web/actions).

| Layer | What was exercised |
|---|---|
| Channel and settings codecs | Exact integer units, GB2312/ASCII/UTF-8 distinctions, unknown/reserved byte preservation, invalid enum handling, VFO attributes, scan sentinels, APRS bit packing, contacts/messages and bitmap pages |
| Broadcast codecs | Four Si4732 banks, FM-only BK1080, common FM bytes, VFO record zero, preset boundaries and preservation of BFO/reserved data |
| Bands | Stock sanitizer and activity rules, group prefix/stride, factory/custom selection, RX/TX boundary classifications, exact field patches, protected padding and high-nibble attributes |
| File workflows | Sparse project hash/coverage validation, no imported session authority, MCU firmware rejection, complete versus partial NOR, strict CSV structure/encoding/mode distinctions and safe overlays |
| Protocol | Stock-derived frame fixtures, CRC/XOR and legacy length declarations, fragmentation, corruption, serialization, timeouts/cancellation, authentication, ACK without mutation, zero-gated responses and sector preservation |
| Write orchestration | All preflight reads before mutation, persisted-backup failure stops writes, stale baseline detection, per-block verified progress, uncertain outcomes and recovery journal |
| Browser adapters | Fake Web Serial/WebUSB/Web Bluetooth API boundaries, exact settings/descriptors, supplied BLE UUIDs, transfer errors and stream/device cleanup |
| Real application in JSDOM | Empty startup, synthetic demo, channel/VFO edits, shared FM views, settings, custom bands and automatic attribute changes, scans, contacts, messages, exports, concrete diffs and offline write refusal |
| UI contracts | Explicit model confirmation, no password retention/error echo, semantic action fields and correct HTML Boolean select behavior |
| Channel tools and history | Overlapping copy/cut/paste, stale cut refusal, stable sorting, raw-slot scan remapping with holes/sentinels, atomic batch generation and undo/redo write boundaries |
| Native CPS DAT | Exact 880,640-byte container, 17-region coverage, opaque SHA-256 envelope, DAT → project → DAT preservation, incomplete export refusal and live overlay protection |
| Normal credential changes | Current-password reauthentication, startup lock refusal, dedicated flag-0 writes, readback/canary and new-password verification, automatic session closure without credential logs |
| K8 Bluetooth | FF12/FFF2/FFF3 model profile, actual property verification, whole-frame/chunked strategies, 120 ms pacing, mixed CRC/placeholder response decoding, CPS versus Android length conventions and profile files |
| Live APRS/session | AX.25/FCS vectors, K8 text/path rules, fixed command payloads, passive events interleaved with replies, changed challenge after location sync, explicit authentication reset, 10-second single-attempt timeout and cancellation |
| New DOM flows | Native DAT export, copy/paste/batch/generation/history, signed BFO, credential clearing/redaction, BLE discovery choices, APRS preview invalidation, escaped receive text, one-shot location and late-result cancellation |
| Browser capabilities | Actual method presence, secure context, Permissions Policy, Android BLE recommendation, embedded-browser guidance and availability explanations without an asynchronous pre-chooser probe |
| Connection lifecycle | Cancellation while a chooser/native open is pending, late native results, setup timeouts, same-device ownership, stale notification/write isolation and idle-disconnect state propagation |
| Android connection UI | Official K8 preset, synchronous user-gesture submission, collapsed advanced fields, discovery locks/cancellation, actual characteristic properties and single-dialog device reuse |
| Application connection regression | Real application DOM with a synthetic chooser/protocol peer; no HELLO after a cancelled chooser, all configuration read ranges, immediate revocation of an open write preview on idle disconnect, local edits retained and a fresh read required after reconnect |
| CPS compatibility additions | English/Chinese headers and enums, independent UTF-8/GB2312 bytes, rejection of ambiguous/unrepresentable text and unknown offset direction, all 14 VFO modulation-conflict reports without changing source bytes |
| Font/resource files | Raw ZK padding, recognizable wrong-file rejection, bounded whole-sector K10FONT ranges, canonical Base64 and SHA-256, independent live-session/generation binding, opaque snapshots/plans and the full readable-window endpoint |
| Font write/recovery | Full-sector tail preservation, preflight baseline checks, immediate per-sector freshness checks, durable recovery before first WRITE, sparse restore with unchanged gaps and a cancelled first block restored through a newly imported recovery file and fresh framed session |
| IndexedDB migration | Upgrade from v1 while retaining configuration snapshots, independent five/three-record retention, transaction completion before writes, blocked upgrades and missing storage |
| Font UI/application | Standalone operation without a channel workspace, import/backup/preview/write/export controls, exact-preview confirmation, disconnect/reconnect invalidation, actual app with synthetic memory plus IndexedDB, persistent-store failure causing zero WRITE and offline recovery export |
| Deployment resource consistency | Nested module changes invalidate the complete module graph and stylesheet URL together; unchanged content keeps stable URLs, relative imports resolve and former flat URLs remain available |
| Single-cell codecs | Strict target and field validation, loaded coverage, unknown/no-op byte preservation, exact RX/TX pairing and band attributes, invalid offset/clamping guards, shared VFO attributes and FM bytes, DCS octal, signed BFO and numeric contacts |
| Inline editing UI | Single-click transitions captured before blur, text-blur and select-change commits, atomic tone controls, invalid-input retention, Enter/Shift+Enter by column and Tab/Shift+Tab by field across pages/reordering, source-record removal, pending-intent serialization, detached-event and stale-result rejection, IME, first-draft unload protection, fixed toolbars, inherited full-editor groups and revision-bound write previews |
| Inline real application | Exported project bytes after a single name edit, invalid then corrected 10 Hz RX input, atomic undo, DCS inversion, reverse labeling, VFO A/B identity, shared FM edits, SW BFO, contact-table separation and zero-frequency VFO refusal in the full editor |

The DOM regression exposed and fixed a real bug where `selected="false"` still
selected an option. The test now checks that editing a channel name preserves
its FM modulation. It also edits a channel from 145 MHz to 430 MHz using the
loaded band plan and verifies the resulting attribute is band 5.

## Layout and editing review

The compact layout replaces stacked summary cards with one workspace status
line. Search and actions remain above the scrolling record region; shared
editing feedback and pagination remain below it. Named column widths, fixed
table layout and one-line cell controls keep editing from expanding a row.
The left record identifiers and right complete-editor actions remain available
while scrolling horizontally. The outer shell has a short-height fallback so
controls remain reachable when the viewport is too short for the fixed grid.

The previous deployed `0.5.0` page was measured in a desktop browser at
1363 × 936 CSS pixels: the initial channel header began at y = 614.77, the
summary cards occupied 79.59 pixels, and an ordinary row was 56 pixels tall.
Opening the first name editor expanded that row to 143.28 pixels. These are
observations of that old page, not inferred CSS dimensions.

The deployed `0.6.0` browser review at the same viewport measured the channel
header at y = 205 and a 28-pixel workspace status line. Both the ordinary row
and its name/frequency editing states measured 38 pixels; the name column
remained 136 pixels wide. One click from a changed name to RX committed the
name and opened RX. An invalid 1 Hz RX value stayed in the original editor with
a red border and a shared error, without a toast; a corrected 10 Hz value
followed by Tab opened TX while retaining its previous value. Two undo actions
restored the synthetic workspace to zero changed bytes.

That review also exposed an outer-content width inherited from the former
auto-margin layout. The content frame now explicitly uses its parent's width,
and the grid permits shrinking; the wide table has its own horizontal scroll.

Automatic commits update only the local workspace. Full device writing still
requires its existing preview, session checks, recovery snapshot and readback.

## Independent stock instruction evidence

| Experiment | Result | Evidence |
|---|---:|---|
| Broadcast load/save and startup bitmap validation | 24 cases passed | [radio-replay.json](evidence/radio-replay.json) |
| Band sanitizer, group scanning/loading and active mode | 26 cases passed | [bands-replay.json](evidence/bands-replay.json) |
| Actual RX/TX classifier instructions at boundaries | 1,212 probes matched | Same band report, compared by `band-codec.test.mjs` |
| Normal password native MAC plus stock AES/authentication | 6 input vectors; correct accepted, one-bit error rejected | [auth-vectors.json](../tests/fixtures/auth-vectors.json), [protocol evidence](protocol.md) |
| Signed BFO consumer and actual receiver property packing | 34 cases passed | [bfo-replay.json](evidence/bfo-replay.json), [BFO](bfo.md) |
| Normal credential set/change/clear and startup lock behavior | 8 cases passed, including the unhooked credential reload function | [credentials-replay.json](evidence/credentials-replay.json), [credentials](credentials.md) |
| Location HELLO, APRS TX gate/FCS and RX notification behavior | 24 cases passed | [live-replay.json](evidence/live-replay.json), [live functions](live-functions.md) |
| APK ARM64 CRC arithmetic and CRC/FFFF decision branches | 10 CRC vectors and 30 decoding branch cases passed | [ble-crc-replay.json](evidence/ble-crc-replay.json); function/block emulation, not full App execution |
| APK64/68 model-specific BLE profile and native CPS DAT | Static call/data flow and actual IL assertions | [ble-aot-profile.json](evidence/ble-aot-profile.json), [cps-dat.json](evidence/cps-dat.json) |
| CPS ZK resource path | Exact-EXE IL assertions passed; 1,316 method bodies inspected | [font-cps.json](evidence/font-cps.json), [CPS font evidence](font-cps-evidence.md); static inspection, not execution of the vendor application |
| Font/glyph consumers and high-region NOR behavior | 24 actual-instruction cases passed | [font-firmware.json](evidence/font-firmware.json), [firmware font evidence](font-firmware-evidence.md); synthetic NOR and explicit hardware/UI hooks |

The reference firmware SHA-256 is
`061759672cc69a1b00420ce6fae67b0756d3db111f8fa4329cadc940dcd17f17`.
The native authentication DLL SHA-256 is
`61a2cef101c4325a622d163edffa35f17c82b33cf4ed3847bd4eaa9a1920581d`.
Vendor binaries are external inputs, not repository contents.

NOR access is replaced by an explicit memory model at the known hardware
boundaries. The native MAC runs in an x86 instruction emulator with only the
required memory-copy hook; no DLL entry point or Windows application is run.
The authentication checks run the ordinary configured-password path, without
engineering or alternate credentials. Function-level and prefix-stop boundaries
are recorded in the protocol/band/radio documents.

## Remaining acceptance boundaries

No physical serial/USB/BLE transfer, flash cycle, RF reception/transmission,
audio path or LCD panel result has been measured in this turn. Browser adapter
tests use fake APIs; the stock experiments do not model an entire board.

The user reports the existing basic Web functions are usable. That report does
not establish physical acceptance of the newly added font/resource flow. No
correct-model official complete ZK payload was available in the retrieved
attachments; its exact package length and real on-screen result remain unknown.
The full resource snapshot is the verified accessible window
`[0x50000, 0x1FF000)`, not an inferred official partition length.

JSDOM validates events and DOM behavior, not pixel rendering or browser device
permission UI. Browser review uses the public HTTPS GitHub Pages site rather
than the executor's localhost. A desktop page review does not establish Android
viewport, Android Bluetooth stack, real permission-picker or Canvas-painting
acceptance. Physical-radio results must be recorded separately.

The K10/K8 GATT binding has been recovered from both APK64 and APK68 AOT call
paths. This resolves model ownership; it does not validate a physical browser
BLE connection. Whole-frame GATT long writes and real notifications remain
device/browser acceptance items. [ble-profile.md](ble-profile.md) distinguishes
the recovered profile, exact sample provenance and hardware boundaries.
[browser-connections.md](browser-connections.md) records browser conditions,
current Android interface support, cancellation semantics and cleanup limits.

The complete recovered K8 ordinary programming scope is enumerated in
[feature-coverage.md](feature-coverage.md). App/cloud account services, firmware
upgrading, calibration/factory operations and unsupported residual schema types
are not silently treated as ordinary channel programming features.
