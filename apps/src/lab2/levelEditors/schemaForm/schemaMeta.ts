// Keys a schema can set with .meta(), beyond zod's own `title` and
// `description`. Import this module from a schema that uses them.

declare module 'zod' {
  interface GlobalMeta {
    /** Names an optional group as a feature a level turns on. */
    feature?: string;
    /** The kind of editor the value wants, when its type does not say. */
    widget?: string;
    placeholder?: string;
    /** The value the lab uses when the setting is not set. */
    defaultValue?: unknown;
    /** For a reference: a dotted path to the values it may name. */
    options?: string;
  }
}

export {};
