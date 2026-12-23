import { BsDate } from '../bs-date.js';
import { BikramSambatError } from '../errors.js';
import { DEFAULT_PATTERN } from '../format.js';
import { transformText } from './transform-text.js';

/** Options for `@ToBsDate()`. */
export interface ToBsDateOptions {
  /** The pattern to parse and serialize with. Defaults to `YYYY-MM-DD`. */
  readonly pattern?: string;
}

/**
 * class-transformer decorator: turns a BS date string into a `BsDate` when a
 * request body or query is transformed (ValidationPipe with
 * `transform: true`). It turns the `BsDate` back into a string when an
 * object is serialized (ClassSerializerInterceptor). Arrays are handled
 * element by element.
 *
 * A string that does not parse is left as it is, so pair this with
 * `@IsBsDate()` to reject it with a validation message:
 *
 * ```ts
 * class ReportQueryDto {
 *   @ToBsDate()
 *   @IsBsDate()
 *   from!: BsDate;
 * }
 * ```
 */
export function ToBsDate(options: ToBsDateOptions = {}): PropertyDecorator {
  const pattern = options.pattern ?? DEFAULT_PATTERN;
  return transformText({
    parse: (text) => {
      try {
        return BsDate.parse(text, pattern);
      } catch (error) {
        if (error instanceof BikramSambatError) return text;
        throw error;
      }
    },
    serialize: (value) =>
      value instanceof BsDate ? value.format(pattern) : value,
  });
}
