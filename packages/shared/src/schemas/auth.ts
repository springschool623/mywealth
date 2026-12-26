import { z } from 'zod';
import type { UserRole } from '../enums/index';
import { CurrencyCodeSchema, type CurrencyCode } from './decimal';

export const ThemeModeSchema = z.enum(['dark', 'light']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const RegisterRequestSchema = z.object({
  email: z
    .string({ required_error: 'Email là bắt buộc' })
    .trim()
    .toLowerCase()
    .email('Email không hợp lệ')
    .max(255, 'Email tối đa 255 ký tự'),
  password: z
    .string({ required_error: 'Mật khẩu là bắt buộc' })
    .min(8, 'Mật khẩu tối thiểu 8 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Họ tên không được để trống')
    .max(120, 'Họ tên tối đa 120 ký tự')
    .optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z
    .string({ required_error: 'Email là bắt buộc' })
    .trim()
    .toLowerCase()
    .email('Email không hợp lệ'),
  password: z.string({ required_error: 'Mật khẩu là bắt buộc' }).min(1, 'Vui lòng nhập mật khẩu'),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UpdateUserSettingsRequestSchema = z
  .object({
    reportingCurrency: CurrencyCodeSchema.optional(),
    timezone: z
      .string()
      .trim()
      .min(1, 'Múi giờ không được để trống')
      .max(64, 'Múi giờ tối đa 64 ký tự')
      .optional(),
    locale: z
      .string()
      .trim()
      .min(2, 'Ngôn ngữ không hợp lệ')
      .max(16, 'Ngôn ngữ tối đa 16 ký tự')
      .optional(),
    theme: ThemeModeSchema.optional(),
  })
  .refine(
    (data) =>
      data.reportingCurrency !== undefined ||
      data.timezone !== undefined ||
      data.locale !== undefined ||
      data.theme !== undefined,
    {
      message: 'Cần cung cấp ít nhất một trường cài đặt để cập nhật',
    },
  );
export type UpdateUserSettingsRequest = z.infer<typeof UpdateUserSettingsRequestSchema>;

export interface UserSettingsDto {
  reportingCurrency: CurrencyCode;
  timezone: string;
  locale: string;
  theme: ThemeMode;
  updatedAt: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  createdAt: string;
  settings: UserSettingsDto;
}

export interface AuthResponseDto {
  user: AuthUserDto;
}

export interface LogoutResponseDto {
  loggedOut: true;
}
