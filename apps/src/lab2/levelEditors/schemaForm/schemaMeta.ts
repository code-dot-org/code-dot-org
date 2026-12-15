// What a schema can tell a form built from it, beyond zod's own `title`
// and `description`. Import this module from a schema that uses it.

declare module 'zod' {
  interface GlobalMeta {
    /** Label of the switch that turns an optional group on. */
    feature?: string;
    /** Names a control to use in place of the one the type would get. */
    widget?: string;
    placeholder?: string;
    /** What the lab does when the setting is not set. */
    defaultValue?: unknown;
    /** For a reference: a dotted path to where its choices are. */
    options?: string;
    /** For a map: a dotted path to the choices for its keys. */
    keyOptions?: string;
  }
}

export {};
