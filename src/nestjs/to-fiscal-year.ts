import { BikramSambatError } from '../errors.js';
import { FiscalYear } from '../fiscal-year.js';
import { transformText } from './transform-text.js';

/**
 * class-transformer decorator: turns a label such as `2083/84` into a
 * `FiscalYear` when a request body or query is transformed (ValidationPipe
 * with `transform: true`). It turns the `FiscalYear` back into its label
 * when an object is serialized (ClassSerializerInterceptor). Arrays are
 * handled element by element.
 *
 * A string that does not parse is left as it is, so pair this with
 * `@IsFiscalYear()` to reject it with a validation message:
 *
 * ```ts
 * class SalesReportQueryDto {
 *   @ToFiscalYear()
 *   @IsFiscalYear()
 *   fy!: FiscalYear;
 * }
 * ```
 */
export function ToFiscalYear(): PropertyDecorator {
  return transformText({
    parse: (text) => {
      try {
        return FiscalYear.parse(text);
      } catch (error) {
        if (error instanceof BikramSambatError) return text;
        throw error;
      }
    },
    serialize: (value) => (value instanceof FiscalYear ? value.label : value),
  });
}
