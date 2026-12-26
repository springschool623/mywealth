import { BadRequestException } from '@nestjs/common';
import { DecimalStringSchema } from '@mywealth/shared';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

const SampleMoneySchema = z.object({
  amount: DecimalStringSchema,
});

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(SampleMoneySchema);

  it('passes valid decimal string payload', () => {
    expect(pipe.transform({ amount: '1500000.50' })).toEqual({ amount: '1500000.50' });
  });

  it('rejects JSON number for financial fields with VALIDATION_ERROR', () => {
    try {
      pipe.transform({ amount: 1500000 });
      fail('Expected BadRequestException to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const response = (err as BadRequestException).getResponse() as { code: string };
      expect(response.code).toBe('VALIDATION_ERROR');
    }
  });
});
