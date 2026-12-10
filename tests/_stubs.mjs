/**
 * A minimal stand-in for the parts of the Foundry API that the data models and pure helpers touch,
 * so they can be imported and checked in Node. Not a test file itself (the runner only picks up *.test.mjs).
 */
export class Field {
  constructor(a, b) {
    this.options = (a && !(a instanceof Field) && typeof a === "object" && !Array.isArray(a)) ? a : (b ?? {});
  }
  initial() {
    const i = this.options.initial;
    return typeof i === "function" ? i() : structuredClone(i);
  }
  clean(v) { return v; }
}
export class SchemaField extends Field {
  constructor(fields, opts) { super(opts ?? {}); this.fields = fields; }
  initial() { return Object.fromEntries(Object.entries(this.fields).map(([k, f]) => [k, f.initial()])); }
  /** Like Foundry's clean: fill in missing keys with their initial values. */
  clean(v) {
    const out = { ...v };
    for (const [k, f] of Object.entries(this.fields)) out[k] = out[k] === undefined ? f.initial() : f.clean(out[k]);
    return out;
  }
}
export class ArrayField extends Field {
  constructor(el, opts = {}) { super(opts); this.element = el; }
  initial() { return this.options.initial ? super.initial() : []; }
}
class TypedObjectField extends Field {
  constructor(el, opts = {}) { super(opts); this.element = el; }
  initial() { return this.options.initial ? super.initial() : {}; }
}
export const fields = {
  SchemaField, ArrayField, TypedObjectField,
  StringField: class extends Field {}, NumberField: class extends Field {}, BooleanField: class extends Field {},
  HTMLField: class extends Field {}, ObjectField: class extends Field { initial() { return this.options.initial ? super.initial() : {}; } }
};

class Base {}
const api = {
  ApplicationV2: Base,
  HandlebarsApplicationMixin: C => class extends C {},
  DialogV2: Base
};

globalThis.foundry ??= {
  data: { fields },
  abstract: { TypeDataModel: class {} },
  utils: {
    deepClone: v => structuredClone(v),
    mergeObject: (a, b) => Object.assign(a, b)
  },
  applications: {
    api,
    handlebars: { renderTemplate: async () => "", loadTemplates: async () => {} },
    sheets: { ActorSheetV2: Base, ItemSheetV2: Base },
    instances: new Map()
  }
};

const { HackData } = await import("../module/data/hack.mjs");

/** A hack with the SRD defaults, as a HackData-shaped object with its getters and methods. */
export function srdHack(patch = {}) {
  const data = merge(new SchemaField(HackData.defineSchema()).initial(), structuredClone(patch));
  return Object.assign(Object.create(HackData.prototype), data);
}

/** Deep-merge plain objects; arrays and other values replace. */
export function merge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    const plain = v && typeof v === "object" && !Array.isArray(v);
    if (plain && target[k] && typeof target[k] === "object" && !Array.isArray(target[k])) merge(target[k], v);
    else target[k] = v;
  }
  return target;
}

/** Check a value against a schema: known keys only, string choices respected. Returns problem paths. */
export function validate(field, value, path = "system", out = []) {
  if (field instanceof SchemaField) {
    if (!value || typeof value !== "object") { out.push(`${path}: not an object`); return out; }
    for (const k of Object.keys(value)) if (!(k in field.fields)) out.push(`${path}.${k}: unknown key`);
    for (const [k, f] of Object.entries(field.fields)) {
      if (value[k] === undefined && f.options?.required !== false && !(f instanceof SchemaField) ) out.push(`${path}.${k}: may not be undefined`);
    }
    for (const [k, f] of Object.entries(field.fields)) if (k in value) validate(f, value[k], `${path}.${k}`, out);
  } else if (field instanceof ArrayField) {
    if (!Array.isArray(value)) out.push(`${path}: not an array`);
    else value.forEach((v, i) => validate(field.element, v, `${path}[${i}]`, out));
  } else if (field.options?.choices && !field.options.choices.includes(value)) {
    out.push(`${path}: "${value}" not in ${field.options.choices.join("|")}`);
  }
  return out;
}

/** Point game.yze.getHack at a hack, for code that looks up the active hack. */
export function useHack(hack) {
  globalThis.game = { yze: { getHack: () => hack } };
  return hack;
}

/** Build a data model instance (character, npc...) from its schema defaults plus overrides. */
export function makeData(Model, patch = {}) {
  const data = new SchemaField(Model.defineSchema()).initial();
  return Object.assign(Object.create(Model.prototype), data, structuredClone(patch));
}
