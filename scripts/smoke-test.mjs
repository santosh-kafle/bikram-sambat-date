/**
 * Checks the built package in `dist/`, as ESM and as CommonJS. The test
 * suite runs against `src/`, so it cannot see problems the build causes.
 * The imports go through `exports` in package.json, as a user's would.
 *
 * Run `npm run build` first, then `npm run test:package`.
 */
import assert from 'node:assert/strict';
import console from 'node:console';
import { createRequire } from 'node:module';
import { inspect } from 'node:util';

const require = createRequire(import.meta.url);

const builds = {
  ESM: [
    await import('bikram-sambat-date'),
    await import('bikram-sambat-date/nestjs'),
  ],
  CommonJS: [
    require('bikram-sambat-date'),
    require('bikram-sambat-date/nestjs'),
  ],
};

for (const [format, [core, nestjs]] of Object.entries(builds)) {
  const { adToBs, BsDate, bsToAd, FiscalYear, InvalidDateError } = core;
  const ad = { year: 2026, month: 7, day: 17 };

  assert.equal(adToBs(ad).toString(), '2083-04-01');
  assert.deepEqual(bsToAd({ year: 2083, month: 4, day: 1 }), ad);
  assert.equal(FiscalYear.parse('2083/84').firstDay.toString(), '2083-04-01');
  assert.throws(() => BsDate.of(2083, 1, 32), InvalidDateError);

  // Bundling renames classes that refer to themselves.
  assert.match(inspect(BsDate.of(2083, 4, 1)), /^BsDate \{/);
  assert.match(inspect(FiscalYear.of(2083)), /^FiscalYear \{/);

  // Both entry points must share one copy of each class.
  const date = new nestjs.ParseBsDatePipe().transform('2083-04-01');
  assert.ok(date instanceof BsDate);
  assert.ok(nestjs.isBsDate(BsDate.of(2083, 4, 1)));
  const fy = new nestjs.ParseFiscalYearPipe().transform('2083/84');
  assert.ok(fy instanceof FiscalYear);

  console.log(`${format}: ok`);
}

// Both builds must export the same names.
const names = (module) =>
  Object.keys(module)
    .filter((name) => name !== 'default' && name !== 'module.exports')
    .sort();
for (const entry of [0, 1]) {
  assert.deepEqual(names(builds.ESM[entry]), names(builds.CommonJS[entry]));
}
