import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import {
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
} from 'class-transformer';
import { IsOptional, validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { BsDate, FiscalYear } from '../src/index.js';
import {
  IsBsDate,
  isBsDate,
  IsFiscalYear,
  isFiscalYear,
  ParseBsDatePipe,
  ParseFiscalYearPipe,
  ToBsDate,
  ToFiscalYear,
} from '../src/nestjs/index.js';

/** Records what TypeScript's emitDecoratorMetadata would for `name: type`. */
const declareType = (target: object, name: string, type: unknown) =>
  Reflect.defineMetadata('design:type', type, target, name);

describe('isBsDate', () => {
  it('accepts BS date strings and BsDate values', () => {
    expect(isBsDate('2083-04-01')).toBe(true);
    expect(isBsDate('२०८३-०४-०१')).toBe(true);
    expect(isBsDate(BsDate.of(2083, 4, 1))).toBe(true);
    expect(isBsDate('1 Shrawan 2083', { pattern: 'D MMMM YYYY' })).toBe(true);
  });

  it('rejects anything else', () => {
    for (const value of ['2083-01-32', '2083/04/01', '', 20830401, null, {}]) {
      expect(isBsDate(value), String(value)).toBe(false);
    }
  });

  it('rejects projected dates when strict', () => {
    expect(isBsDate('2090-01-01')).toBe(true);
    expect(isBsDate('2090-01-01', { strict: true })).toBe(false);
    expect(isBsDate(BsDate.of(2090, 1, 1), { strict: true })).toBe(false);
    expect(isBsDate('2083-01-01', { strict: true })).toBe(true);
  });
});

describe('@IsBsDate', () => {
  class InvoiceDto {
    @IsBsDate()
    issuedOn!: unknown;

    @IsOptional()
    @IsBsDate({ strict: true })
    filedOn?: unknown;

    @IsOptional()
    @IsBsDate({}, { each: true })
    holidays?: unknown[];
  }

  const errorsFor = async (plain: object) =>
    (await validate(plainToInstance(InvoiceDto, plain))).flatMap((e) =>
      Object.values(e.constraints ?? {}),
    );

  it('passes valid dates', async () => {
    expect(
      await errorsFor({
        issuedOn: '2083-04-01',
        filedOn: '2083-04-02',
        holidays: ['2083-04-03', '2083-04-04'],
      }),
    ).toEqual([]);
  });

  it('explains what is wrong', async () => {
    expect(await errorsFor({ issuedOn: '2083-13-01' })).toEqual([
      'issuedOn must be a BS date (YYYY-MM-DD)',
    ]);
    expect(
      await errorsFor({ issuedOn: '2083-04-01', filedOn: '2090-01-01' }),
    ).toEqual([
      'filedOn must be a BS date (YYYY-MM-DD) from a published calendar',
    ]);
    expect(
      await errorsFor({
        issuedOn: '2083-04-01',
        holidays: ['2083-04-03', 'x'],
      }),
    ).toEqual(['each value in holidays must be a BS date (YYYY-MM-DD)']);
  });
});

describe('@ToBsDate with ValidationPipe', () => {
  class ReportQueryDto {
    @ToBsDate()
    @IsBsDate()
    from!: BsDate;

    @IsOptional()
    @ToBsDate({ pattern: 'D MMMM YYYY' })
    @IsBsDate({ pattern: 'D MMMM YYYY' })
    to?: BsDate;

    @IsOptional()
    @ToBsDate()
    @IsBsDate({}, { each: true })
    days?: BsDate[];
  }
  // CartNext compiles with emitDecoratorMetadata; record the same types.
  declareType(ReportQueryDto.prototype, 'from', BsDate);
  declareType(ReportQueryDto.prototype, 'to', BsDate);
  declareType(ReportQueryDto.prototype, 'days', Array);

  // CartNext's global pipe (src/app.setup.ts).
  const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const run = (body: object) =>
    pipe.transform(body, { type: 'query', metatype: ReportQueryDto });

  it('turns strings into BsDate values', async () => {
    const dto = (await run({
      from: '2083-04-01',
      to: '31 Asar 2084',
      days: ['2083-04-01', '२०८३-०४-०२'],
    })) as ReportQueryDto;
    expect(dto.from).toBeInstanceOf(BsDate);
    expect(dto.from.toString()).toBe('2083-04-01');
    expect(dto.to?.toString()).toBe('2084-03-31');
    expect(dto.days?.map(String)).toEqual(['2083-04-01', '2083-04-02']);
  });

  it('answers 400 with the validation message', async () => {
    await expect(run({ from: '2083-04-32' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    try {
      await run({ from: 'not a date' });
    } catch (error) {
      expect((error as BadRequestException).getResponse()).toMatchObject({
        statusCode: 400,
        message: ['from must be a BS date (YYYY-MM-DD)'],
      });
    }
  });

  it('serializes BsDate back to strings', () => {
    const dto = plainToInstance(ReportQueryDto, {
      from: '2083-04-01',
      to: '1 Shrawan 2083',
      days: ['2083-04-01'],
    });
    expect(instanceToPlain(dto)).toEqual({
      from: '2083-04-01',
      to: '1 Shrawan 2083',
      days: ['2083-04-01'],
    });
    expect(JSON.parse(JSON.stringify(dto))).toEqual({
      from: '2083-04-01',
      to: '2083-04-01',
      days: ['2083-04-01'],
    });
  });
});

describe('objects where a string is expected', () => {
  class RangeDto {
    @IsOptional()
    @ToBsDate()
    @IsBsDate()
    from?: BsDate;

    @Expose({ name: 'to_date' })
    @IsOptional()
    @ToBsDate()
    @IsBsDate()
    to?: BsDate;

    @IsOptional()
    @ToFiscalYear()
    @IsFiscalYear()
    fy?: FiscalYear;

    @IsOptional()
    @ToBsDate()
    @IsBsDate({}, { each: true })
    days?: BsDate[];
  }
  declareType(RangeDto.prototype, 'from', BsDate);
  declareType(RangeDto.prototype, 'to', BsDate);
  declareType(RangeDto.prototype, 'fy', FiscalYear);
  declareType(RangeDto.prototype, 'days', Array);

  it.each([true, false])(
    'answers 400, not 500 (enableImplicitConversion: %s)',
    async (enableImplicitConversion) => {
      const pipe = new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion },
      });
      for (const body of [
        { from: {} },
        { from: { year: 2083, month: 4, day: 1 } },
        { from: { toString: 1, valueOf: 1 } },
        { from: [{}] },
        // A repeated query parameter, where one value is expected.
        { from: ['2083-04-01', '2083-04-02'] },
        { to_date: {} },
        { fy: {} },
        { fy: ['2083/84', '2084/85'] },
        { days: [{}] },
        { days: {} },
      ]) {
        await expect(
          pipe.transform(body, { type: 'body', metatype: RangeDto }),
          JSON.stringify(body),
        ).rejects.toThrow(BadRequestException);
      }
    },
  );

  it('keeps values that are already BsDate', () => {
    const from = BsDate.of(2083, 4, 1);
    const dto = plainToInstance(RangeDto, { from, days: [from] });
    expect(dto.from).toBe(from);
    expect(dto.days).toEqual([from]);
    expect(dto.days?.[0]).toBe(from);

    const copy = instanceToInstance(dto);
    expect(copy.from).toBe(from);
    expect(copy.days?.[0]).toBe(from);
  });
});

describe('fields renamed with @Expose({ name })', () => {
  class RenamedDto {
    @Expose({ name: 'to_date' })
    @IsOptional()
    @ToBsDate()
    @IsBsDate()
    to?: BsDate;

    @Expose({ name: 'fiscal_year' })
    @IsOptional()
    @ToFiscalYear()
    @IsFiscalYear()
    fy?: FiscalYear;
  }
  declareType(RenamedDto.prototype, 'to', BsDate);
  declareType(RenamedDto.prototype, 'fy', FiscalYear);

  const plain = { to_date: '2083-04-01', fiscal_year: '2083/84' };

  it.each([true, false])(
    'converts them (enableImplicitConversion: %s)',
    async (enableImplicitConversion) => {
      const pipe = new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion },
      });
      const run = (query: object) =>
        pipe.transform(query, {
          type: 'query',
          metatype: RenamedDto,
        }) as Promise<RenamedDto>;

      const dto = await run(plain);
      expect(dto.to).toBeInstanceOf(BsDate);
      expect(dto.to?.toString()).toBe('2083-04-01');
      expect(dto.fy).toBeInstanceOf(FiscalYear);
      expect(dto.fy?.label).toBe('2083/84');
      // A bad value must be reported, not dropped as if it were missing.
      await expect(run({ to_date: 'x' })).rejects.toThrow(BadRequestException);
      await expect(run({ fiscal_year: 'x' })).rejects.toThrow(
        BadRequestException,
      );
    },
  );

  it('serializes them under the exposed name', () => {
    expect(instanceToPlain(plainToInstance(RenamedDto, plain))).toEqual(plain);
  });
});

describe('ParseBsDatePipe', () => {
  it('parses a route or query value', () => {
    const date = new ParseBsDatePipe().transform('2083-04-01');
    expect(date).toBeInstanceOf(BsDate);
    expect(date?.toString()).toBe('2083-04-01');
    expect(
      new ParseBsDatePipe({ pattern: 'D MMMM YYYY' })
        .transform('1 Saun 2083')
        ?.toString(),
    ).toBe('2083-04-01');
  });

  it('answers 400 for anything else', () => {
    const pipe = new ParseBsDatePipe();
    for (const value of ['2083-04-32', 'yesterday', undefined, 42]) {
      expect(() => pipe.transform(value), String(value)).toThrow(
        BadRequestException,
      );
    }
    try {
      pipe.transform('2083-04-32');
    } catch (error) {
      expect((error as BadRequestException).getStatus()).toBe(400);
      expect((error as BadRequestException).message).toMatch(
        /^Validation failed \(BS date YYYY-MM-DD is expected\)/,
      );
    }
  });

  it('lets a missing value through when optional', () => {
    const pipe = new ParseBsDatePipe({ optional: true });
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(pipe.transform('')).toBeUndefined();
    expect(() => pipe.transform('nope')).toThrow(BadRequestException);
  });

  it('rejects projected dates when strict', () => {
    const pipe = new ParseBsDatePipe({ strict: true });
    expect(pipe.transform('2083-04-01')?.toString()).toBe('2083-04-01');
    expect(() => pipe.transform('2090-01-01')).toThrow(BadRequestException);
  });

  it('can be created by Nest without arguments', () => {
    // Nest instantiates pipes passed as classes; @Optional() makes the
    // options parameter injectable as undefined.
    const optional = Reflect.getMetadata(
      'optional:paramtypes',
      ParseBsDatePipe,
    ) as number[] | undefined;
    expect(optional).toContain(0);
    expect(new ParseBsDatePipe().transform('2083-04-01')).toBeInstanceOf(
      BsDate,
    );
  });
});

describe('isFiscalYear', () => {
  it('accepts fiscal year labels and FiscalYear values', () => {
    expect(isFiscalYear('2083/84')).toBe(true);
    expect(isFiscalYear('2083/2084')).toBe(true);
    expect(isFiscalYear('२०८३/८४')).toBe(true);
    expect(isFiscalYear('2199/00')).toBe(true);
    expect(isFiscalYear(FiscalYear.of(2083))).toBe(true);
  });

  it('rejects anything else', () => {
    for (const value of [
      '2083/85',
      '2083-84',
      '2083',
      '2200/01',
      '',
      2083,
      null,
      BsDate.of(2083, 4, 1),
    ]) {
      expect(isFiscalYear(value), String(value)).toBe(false);
    }
  });
});

describe('@IsFiscalYear and @ToFiscalYear with ValidationPipe', () => {
  class SalesReportQueryDto {
    @ToFiscalYear()
    @IsFiscalYear()
    fy!: FiscalYear;

    @IsOptional()
    @ToFiscalYear()
    @IsFiscalYear({ each: true })
    compareWith?: FiscalYear[];
  }
  declareType(SalesReportQueryDto.prototype, 'fy', FiscalYear);
  declareType(SalesReportQueryDto.prototype, 'compareWith', Array);

  // CartNext's global pipe (src/app.setup.ts).
  const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const run = (query: object) =>
    pipe.transform(query, { type: 'query', metatype: SalesReportQueryDto });

  it('turns labels into FiscalYear values', async () => {
    const dto = (await run({
      fy: '2083/84',
      compareWith: ['2081/82', '2082/2083'],
    })) as SalesReportQueryDto;
    expect(dto.fy).toBeInstanceOf(FiscalYear);
    expect(dto.fy.firstDay.toString()).toBe('2083-04-01');
    expect(dto.compareWith?.map(String)).toEqual(['2081/82', '2082/83']);
  });

  it('answers 400 with the validation message', async () => {
    try {
      await run({ fy: '2083/85', compareWith: ['2081/82', 'x'] });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        statusCode: 400,
        message: [
          'fy must be a fiscal year (such as 2083/84)',
          'each value in compareWith must be a fiscal year (such as 2083/84)',
        ],
      });
    }
  });

  it('serializes FiscalYear back to labels', () => {
    const dto = plainToInstance(SalesReportQueryDto, {
      fy: '2083/2084',
      compareWith: ['2082/83'],
    });
    const plain = { fy: '2083/84', compareWith: ['2082/83'] };
    expect(instanceToPlain(dto)).toEqual(plain);
    expect(JSON.parse(JSON.stringify(dto))).toEqual(plain);
  });
});

describe('ParseFiscalYearPipe', () => {
  it('parses a route or query value', () => {
    const fy = new ParseFiscalYearPipe().transform('2083/84');
    expect(fy).toBeInstanceOf(FiscalYear);
    expect(fy?.label).toBe('2083/84');
  });

  it('answers 400 for anything else', () => {
    const pipe = new ParseFiscalYearPipe();
    for (const value of ['2083/85', '2200/01', 'this year', undefined, 2083]) {
      expect(() => pipe.transform(value), String(value)).toThrow(
        BadRequestException,
      );
    }
    expect(() => pipe.transform('2083/85')).toThrow(
      /^Validation failed \(fiscal year such as 2083\/84 is expected\)/,
    );
  });

  it('lets a missing value through when optional', () => {
    const pipe = new ParseFiscalYearPipe({ optional: true });
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(pipe.transform('')).toBeUndefined();
    expect(() => pipe.transform('nope')).toThrow(BadRequestException);
  });

  it('can be created by Nest without arguments', () => {
    const optional = Reflect.getMetadata(
      'optional:paramtypes',
      ParseFiscalYearPipe,
    ) as number[] | undefined;
    expect(optional).toContain(0);
  });
});
