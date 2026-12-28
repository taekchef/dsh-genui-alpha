/** GenUI Live v1 • proposal 0.7. Only data crosses a runtime boundary.
 * Runtime validation and size limits are mandatory in addition to these types. */
export type Key = string | number
export type Scalar = string | number | boolean | null
export type Json = Scalar | readonly Json[] | { readonly [field: string]: Json }
export type Id = string
export interface Span { start: number; end: number } // UTF-16, [start,end), LF body
export interface Scope {
  protocol: 1
  instance: Id
  epoch: number
}
export interface Revisions {
  sourceRev: number
  frameRev: number
  throughSeq: number
}
export type Action = 'press' | 'switch' | 'input' | 'commit' | 'seek' | 'leave' | 'pin' | 'unpin' | 'cancel'
export interface Binding {
  target: Id
  kind: Action
  handle: Id
  relation?: Id
}
export type Entry = { id: Id; name: string; text?: string; children?: readonly Entry[];
  props?: Readonly<Record<string, Json>>; events?: readonly Binding[];
  source: Span; key?: Key; dataRef?: Id; assetRef?: Id; relation?: Id; item?: Key }
export type Cell = Readonly<Record<string, Scalar>>
export type Asset =
  | { id: Id; kind: 'builtin'; name: string }
  | { id: Id; kind: 'image'; mime: 'image/png' | 'image/jpeg'; bytes: ArrayBuffer }
export type Problem = {
  code: 'SOURCE' | 'VERSION' | 'SYNTAX' | 'NAME' | 'PROP' | 'CHILD' | 'HOOK' |
        'KEY' | 'DATA' | 'ASSET' | 'BUDGET' | 'EXEC' | 'PROTOCOL' | 'HOST' | 'SHARE'
  scope: 'node' | 'unit' | 'instance' | 'bridge'
  at?: Span; field?: string; expected?: string; gotType?: string; limit?: number
}
export interface Frame extends Revisions {
  root: Entry
  tables: readonly { id: Id; rows: readonly Cell[] }[]
  relations: readonly { id: Id; key: string; status: 'idle' | 'preview' | 'fixed';
    current: Key | null; display: Key | null }[]
  assets: readonly Asset[]
  problems: readonly Problem[]
}
export type Intent =
  | { kind: 'press' | 'unpin' }
  | { kind: 'switch'; value: boolean }
  | { kind: 'input' | 'commit'; value: string | number; edit: number }
  | { kind: 'cancel'; value: number; edit: number }
  | { kind: 'seek' | 'pin'; key: Key; token: number }
  | { kind: 'leave'; token: number }
export type Input = { seq: number; baseFrame: number; target: Id; handle: Id; action: Intent }
export type Envelope<T> = Scope & T
/** host -> logic. The executable worker comes from the plugin, never the message. */
export type ToLogic = Envelope<
  | { type: 'boot'; wasm: ArrayBuffer; catalogVersion: 1 }
  | { type: 'source'; sourceRev: number; phase: 'open' | 'closed' | 'stopped'; body: string }
  | { type: 'event'; event: Input }
  | { type: 'ack'; frameRev: number }
  | { type: 'dispose' }>
export type FromLogic = Envelope<
  | { type: 'ready' }
  | { type: 'frame'; frame: Frame }
  | { type: 'rejected'; seq: number; code: Problem['code'] }
  | { type: 'fault'; sourceRev: number; problem: Problem; fatal: boolean }>
/** host <-> trusted renderer in a sandbox, via a per-instance authenticated port */
export interface ThemeSeed { dark: boolean; locale: string; font?: string; ink?: string; paper?: string }
export type ToView = Envelope<
  | { type: 'theme'; value: ThemeSeed }
  | { type: 'paint'; frame: Frame }
  | { type: 'readonly'; problem?: Problem }
  | { type: 'rejected'; seq: number; code: Problem['code'] }
  | { type: 'dispose' }>
export type FromView = Envelope<
  | { type: 'ready' }
  | { type: 'painted'; frameRev: number; eligible: readonly Id[] }
  | { type: 'event'; event: Input }
  | { type: 'invalidate'; targets: readonly Id[] }
  | { type: 'height'; px: number }
  | { type: 'fault'; problem: Problem }>
/** The plugin, not the generated program, constructs this internal receipt. */
export interface Receipt extends Scope {
  target: Id; seq: number; frameRev: number; field: string
  value: boolean | number
}
/** Reuse the existing α.2 packet. Existing HTML views also carry JSON. */
export type ContextPacket = {sessionId: string; watch: true} | {
  sessionId: string; id: string; views: readonly {view: string; state: Record<string,Json>}[]
}
