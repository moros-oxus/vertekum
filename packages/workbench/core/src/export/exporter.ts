import type { ZodTypeAny } from 'zod';
import type { ResolverDocument } from '../document/resolver-types';
import type { Token } from '../document/types';
import type { DtcgNode } from '../dtcg/parse';

/** Service-registry key under which @vertekum/ext-export publishes the exporter registry. */
export const EXPORTER_SERVICE = 'exporter';

/** One emitted artifact. `path` is relative; the caller (route/CLI) decides the output dir + writes it. */
export interface OutputFile {
  path: string;
  content: string;
}

/**
 * A composition's version axis, with the collection projected onto each version (token versions:
 * a version's value stored in the token — `dtcg/versions.ts`). Present only when the composition
 * declares a `version` modifier. An exporter resolving a selection resolves it against
 * `tokensAt(<the selection's version>)`; `resolveValues(resolver, selection, tokensAt(v))`.
 */
export interface VersionView {
  /** The version modifier's name in the resolver. */
  modifier: string;
  /** Its contexts, in order — the version order. */
  order: string[];
  default: string;
  /** The collection's tokens as of `version` — generated tokens re-generated on the projection. */
  tokensAt(version: string): Token[];
  /**
   * A selection resolved and materialized against its version's projection — any combination,
   * e.g. `{ 'color-scheme': 'dark', version: 'v2' }`, which `variants` (one modifier at a time)
   * never hold.
   */
  resolveAt(selection: Record<string, string>): Token[];
  /**
   * The staged collection files as of `version` (the same form `ExporterInput.files` has), for
   * exporters that hand files to an external tool. Present when `files` is.
   */
  filesAt?(version: string): Promise<Record<string, DtcgNode>>;
}

/** One composition, resolved: the same bundle shape an exporter receives for the single case. */
export interface ResolvedComposition {
  /** The composition (resolver document) name, as configured on the target. */
  name: string;
  base: Token[];
  variants: Array<{ modifier: string; context: string; tokens: Token[] }>;
  resolver: ResolverDocument;
  versions?: VersionView;
}

/** What an exporter receives: a pre-resolved bundle (base + per-context) AND the raw resolver + tokens. */
export interface ExporterInput {
  base: Token[];
  variants: Array<{ modifier: string; context: string; tokens: Token[] }>;
  resolver: ResolverDocument;
  tokens: Token[];
  /** The composition's version axis and projections, when it declares one. */
  versions?: VersionView;
  /** The target's effective id — artifact identity for exporters that record where output came from. */
  target?: string;
  /**
   * Every composition the target named, resolved, in configured order. Present only for a
   * `compositions` target; `base`/`variants`/`resolver` then hold the FIRST of them, so an
   * exporter that knows nothing of this field behaves exactly as it did.
   */
  compositions?: ResolvedComposition[];
  /**
   * The collection's raw file trees (sets and resolvers), verbatim, keyed by file name. For
   * exporters that hand files to an external tool rather than consuming resolved bundles.
   */
  files?: Record<string, DtcgNode>;
  options?: unknown;
}

/** A pure, headless output format. Async-capable (e.g. a terrazzo bridge awaits its own build). */
export interface Exporter {
  id: string;
  name: string;
  /**
   * The shape of a target's `options` for THIS exporter. `check` validates against it and
   * `describe` publishes it, so an agent can configure a third-party exporter without reading its
   * source (ADR-0029). The exporter owns the meaning of `options`; the target shape stays fixed.
   */
  optionsSchema?: ZodTypeAny;
  transform(input: ExporterInput): OutputFile[] | Promise<OutputFile[]>;
}

/** The registry (seeded by the kernel; exporter extensions get() it and register their plugs). */
export interface ExporterService {
  register(exporter: Exporter): void;
  get(id: string): Exporter | undefined;
  list(): Exporter[];
  subscribe(listener: () => void): () => void;
}
