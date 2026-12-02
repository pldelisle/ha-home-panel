// The config as YAML text: the closed shape of the schema in block style, for the "Copy as YAML" button (spec 42).
// Pattern: a pure emitter over the one schema (`panelConfig`), whose key order it follows; texts are quoted by the rule of YAML 1.1, the most literal reader Home
// Assistant's own parser has been, so what is written reads back as what it was (ADR 0015 names the reminder `at: "20:00"`, which 1.1 reads as a number of minutes).
// Must not: touch the DOM or a global, validate (it writes what it is handed, `checkConfig` says what is wrong), emit a flow style (an empty list or block, `[]` or `{}`, is the one exception), an anchor or a tag, or depend on a YAML library.
import type {Struct} from 'superstruct';
import {isRecord, panelConfig} from './config.ts';

// `any` is how superstruct itself types "a struct of anything"
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyStruct = Struct<any, any>;

/** The words YAML 1.1 reads as a yes/no or as nothing, which a text of the same spelling must be quoted for. */
const RESERVED = new Set(['y', 'n', 'yes', 'no', 'true', 'false', 'on', 'off', 'null']);

/** A text that is safe to write bare: it starts with a letter or an underscore and holds only letters, digits and `_ . - /` and inner spaces (no colon, no `#`, no quote). */
const PLAIN = /^[\p{L}_](?:[\p{L}\p{N}_.\-/ ]*[\p{L}\p{N}_.\-/])?$/u;

/**
 * What JSON leaves bare but a YAML 1.1 reader does not take inside quotes: the line breaks YAML adds to `\n` (NEL, LS, PS), which it would fold to a space, and
 * the characters it refuses outright (DEL, the C1 controls, U+FFFE and U+FFFF); each is written as its `\u` escape.
 */
const UNPRINTABLE = /[\u007f-\u009f\u2028\u2029\ufffe\uffff]/g;

/** A text as YAML writes it: bare when every reader reads it back as that text, else in double quotes (JSON's escapes are YAML's). */
function scalar(text: string): string {
  if (PLAIN.test(text) && !RESERVED.has(text.toLowerCase())) return text;
  return JSON.stringify(text).replace(UNPRINTABLE, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** A number, a yes/no, nothing or a text, as YAML writes it; a number that is not finite has no spelling a config uses, so it is written as nothing. */
function leaf(value: unknown): string {
  if (typeof value === 'string') return scalar(value);
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'boolean') return String(value);
  return 'null';
}

/** The struct a value has: an `either` picks by the value that is there. */
function shapeOf(struct: AnyStruct | undefined, value: unknown): AnyStruct | undefined {
  let shape = struct;
  while (shape?.type === 'either') shape = (shape.schema as (v: unknown) => AnyStruct)(value);
  return shape;
}

/** The keys of `value` in the schema's order, then the ones the schema does not know in the order they came. */
function keysOf(value: Record<string, unknown>, shape: AnyStruct | undefined): string[] {
  const own = Object.keys(value).filter(key => value[key] !== undefined);
  if (shape?.type !== 'object') return own;
  const known = Object.keys(shape.schema as object);
  return [...known.filter(key => own.includes(key)), ...own.filter(key => !known.includes(key))];
}

/** Whether a value is written on the lines under its key and not after it. */
const isBlock = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : isRecord(value) && keysOf(value, undefined).length > 0;

/** The lines of one value at the indentation given, with `struct` the schema's shape for it when there is one. */
function lines(value: unknown, struct: AnyStruct | undefined, indent: string): string[] {
  const shape = shapeOf(struct, value);
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${indent}[]`];
    const item = shape?.type === 'array' ? (shape.schema as AnyStruct) : undefined;
    return value.flatMap(entry => {
      const written = lines(entry, item, inner);
      // the dash takes the place of the first line's indentation, so `- key: v` and `- - a` read as YAML writes them
      return [`${indent}- ${written[0].slice(inner.length)}`, ...written.slice(1)];
    });
  }
  if (isRecord(value)) {
    const keys = keysOf(value, shape);
    if (keys.length === 0) return [`${indent}{}`];
    const children = shape?.type === 'object' ? (shape.schema as Record<string, AnyStruct>) : {};
    return keys.flatMap(key => {
      const written = lines(value[key], children[key], inner);
      return isBlock(value[key])
        ? [`${indent}${scalar(key)}:`, ...written]
        : [`${indent}${scalar(key)}: ${written[0].slice(inner.length)}`];
    });
  }
  return [`${indent}${leaf(value)}`];
}

/**
 * The config as YAML text, ending in a newline: two-space indent, lists with `- `, keys in the schema's order (a key the schema does not know follows the
 * ones it does), and a text quoted whenever YAML 1.1 would read it as something else (`on`, `yes`, `20:00`, a leading `#`, a colon, an empty text).
 */
export function toYaml(config: unknown): string {
  return `${lines(config, panelConfig, '').join('\n')}\n`;
}
