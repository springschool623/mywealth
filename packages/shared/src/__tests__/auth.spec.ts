import { describe, expect, it } from 'vitest';
import {
  LoginRequestSchema,
  RegisterRequestSchema,
  UpdateUserSettingsRequestSchema,
} from '../index';

describe('RegisterRequestSchema', () => {
  it('normalizes email and accepts valid payload', () => {
    const parsed = RegisterRequestSchema.parse({
      email: '  Alice@Example.COM  ',
      password: 'strong-password-123',
      fullName: '  Alice Nguyen  ',
    });
    expect(parsed).toEqual({
      email: 'alice@example.com',
      password: 'strong-password-123',
      fullName: 'Alice Nguyen',
    });
  });

  it('rejects short password and invalid email', () => {
    expect(() =>
      RegisterRequestSchema.parse({ email: 'not-an-email', password: 'strong-password-123' }),
    ).toThrow();
    expect(() =>
      RegisterRequestSchema.parse({ email: 'a@b.com', password: 'short' }),
    ).toThrow();
  });
});

describe('LoginRequestSchema', () => {
  it('lowercases email and requires non-empty password', () => {
    expect(LoginRequestSchema.parse({ email: 'USER@EXAMPLE.COM', password: 'pw' })).toEqual({
      email: 'user@example.com',
      password: 'pw',
    });
    expect(() => LoginRequestSchema.parse({ email: 'user@example.com', password: '' })).toThrow();
  });
});

describe('UpdateUserSettingsRequestSchema', () => {
  it('accepts partial valid settings', () => {
    expect(UpdateUserSettingsRequestSchema.parse({ reportingCurrency: 'USD' })).toEqual({
      reportingCurrency: 'USD',
    });
    expect(
      UpdateUserSettingsRequestSchema.parse({
        timezone: 'Asia/Ho_Chi_Minh',
        locale: 'vi-VN',
        theme: 'light',
      }),
    ).toEqual({
      timezone: 'Asia/Ho_Chi_Minh',
      locale: 'vi-VN',
      theme: 'light',
    });
  });

  it('rejects empty object and invalid theme/currency', () => {
    expect(() => UpdateUserSettingsRequestSchema.parse({})).toThrow();
    expect(() => UpdateUserSettingsRequestSchema.parse({ theme: 'blue' })).toThrow();
    expect(() => UpdateUserSettingsRequestSchema.parse({ reportingCurrency: 'vnd' })).toThrow();
  });
});
