import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { RegisterDto } from './register.dto';
import { ResetPasswordDto } from './reset-password.dto';
import { ChangePasswordDto } from './change-password.dto';

const errorsFor = async (cls: any, body: object) => validate(plainToInstance(cls, body));
const passwordErrors = (errs: Awaited<ReturnType<typeof validate>>, field: string) =>
  errs.filter((e) => e.property === field);

describe('password policy: 10+ characters for new passwords (SEC-10)', () => {
  it('register rejects 9 characters and accepts 10', async () => {
    const base = { email: 'a@b.com', name: 'A', phone: '01000000000' };
    expect(passwordErrors(await errorsFor(RegisterDto, { ...base, password: '123456789' }), 'password')).toHaveLength(1);
    expect(passwordErrors(await errorsFor(RegisterDto, { ...base, password: '1234567890' }), 'password')).toHaveLength(0);
  });

  it('reset rejects 9 characters and accepts 10', async () => {
    const base = { token: '3f2b1c0a-8a5e-4f70-9d55-0c1b7d3b2a11' };
    expect(passwordErrors(await errorsFor(ResetPasswordDto, { ...base, newPassword: '123456789' }), 'newPassword')).toHaveLength(1);
    expect(passwordErrors(await errorsFor(ResetPasswordDto, { ...base, newPassword: '1234567890' }), 'newPassword')).toHaveLength(0);
  });

  it('change-password rejects a 9-character new password and accepts 10', async () => {
    expect(passwordErrors(await errorsFor(ChangePasswordDto, { currentPassword: 'old', newPassword: '123456789' }), 'newPassword')).toHaveLength(1);
    expect(passwordErrors(await errorsFor(ChangePasswordDto, { currentPassword: 'old', newPassword: '1234567890' }), 'newPassword')).toHaveLength(0);
  });
});
