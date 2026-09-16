import type { validation as Ar } from "../ar/validation";

export const validation: typeof Ar = {
  required: "This field is required",
  invalidEmail: "Enter a valid email",
  invalidPhone: "Enter a valid mobile number",
  minLength: "Must be at least {min} characters",
  maxLength: "Must be at most {max} characters",
  passwordMin: "Password must be at least {min} characters",
  passwordsMismatch: "Passwords don't match",
  samePassword: "The new password must be different from the current one",
  number: "Enter a number",
  positiveNumber: "Enter a number greater than zero",
  nonNegativeNumber: "Enter zero or more",
  integer: "Enter a whole number",
  min: "Minimum is {min}",
  max: "Maximum is {max}",
  reasonRequired: "Please enter a reason",
  fileTooLarge: "File is larger than {size}",
  invalidFileType: "This file type isn't supported",
};
