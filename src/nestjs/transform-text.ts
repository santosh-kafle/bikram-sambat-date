import { Transform, Type } from 'class-transformer';

/** How a decorator made by `transformText` converts one value. */
export interface TextConversion {
  /** Converts a string, or returns it as it is if it does not parse. */
  readonly parse: (text: string) => unknown;
  /** Converts a value back to a string; other values stay as they are. */
  readonly serialize: (value: unknown) => unknown;
}

/** Applies `convert` to a value, or to each element of an array. */
const each = (value: unknown, convert: (item: unknown) => unknown): unknown =>
  Array.isArray(value)
    ? value.map((item) => each(item, convert))
    : convert(value);

/**
 * A class-transformer decorator that parses strings on the way in and
 * serializes them on the way out, element by element for arrays. Anything
 * else is left for validation to reject.
 */
export function transformText(conversion: TextConversion): PropertyDecorator {
  const { parse, serialize } = conversion;

  // Usually read `value`: `key` is the property's name, but with
  // `@Expose({ name })` the input has the exposed name instead. Strings reach
  // `value` unchanged. Objects do not: class-transformer has already copied
  // them, a `BsDate` included, so take those from the input itself.
  const toClass = Transform(
    ({ value, key, obj }) => {
      const input = (obj as Record<string, unknown>)[key];
      const raw = typeof input === 'object' && input !== null ? input : value;
      return each(raw, (item) =>
        typeof item === 'string' ? parse(item) : item,
      );
    },
    { toClassOnly: true },
  );
  const toPlain = Transform(({ value }) => each(value, serialize), {
    toPlainOnly: true,
  });

  return (target, propertyKey) => {
    // With `enableImplicitConversion`, class-transformer would build the
    // declared type from an object in the input, such as `{ "from": {} }`:
    // `new BsDate()` throws, and the client gets a 500, not a 400. Declaring
    // a plain object prevents that. `Type` also records the declared type to
    // build arrays with, so give it a target that has none.
    Type(() => Object)({ constructor: target.constructor }, propertyKey);
    toClass(target, propertyKey);
    toPlain(target, propertyKey);
  };
}
