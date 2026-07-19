import { Transform } from 'class-transformer';

/**
 * Strict boolean coercion for DTO fields.
 *
 * The global ValidationPipe runs with `enableImplicitConversion: true`, which
 * coerces ANY non-empty string ("yes", "definitely-not-a-boolean") to `true`
 * for boolean-typed properties BEFORE @IsBoolean runs — silently accepting
 * garbage. Reading the RAW value from `obj` bypasses that coercion: only
 * true/false/"true"/"false" convert; anything else is passed through
 * unconverted so @IsBoolean rejects it with a 400.
 *
 * Usage (place above @IsBoolean):
 *   @ToBoolean()
 *   @IsBoolean()
 *   isActive?: boolean;
 */
export function ToBoolean(): PropertyDecorator {
  return Transform(({ obj, key }) => {
    const raw = obj?.[key];
    if (raw === true || raw === 'true') return true;
    if (raw === false || raw === 'false') return false;
    return raw;
  });
}
