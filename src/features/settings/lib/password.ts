export type PasswordCheck = { id: string; label: string; met: boolean };

export const MIN_PASSWORD_LENGTH = 8;

/** Requirements shown as a live checklist. */
export const checkPassword = (password: string): PasswordCheck[] => [
  {
    id: "length",
    label: `At least ${MIN_PASSWORD_LENGTH} characters`,
    met: password.length >= MIN_PASSWORD_LENGTH,
  },
  {
    id: "case",
    label: "Upper and lower case letters",
    met: /[a-z]/.test(password) && /[A-Z]/.test(password),
  },
  { id: "number", label: "At least one number", met: /\d/.test(password) },
];

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string };

/** Heuristic strength: length, variety and penalties for repetition / common patterns. */
export const passwordStrength = (password: string): Strength => {
  if (!password) return { score: 0, label: "" };

  let points = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) points++;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password)) points++;
  if (/[^A-Za-z0-9]/.test(password)) points++;

  if (
    /^(.)\1+$/.test(password) ||
    /^(password|12345678|qwertyui)/i.test(password)
  )
    points = Math.min(points, 1);
  if (new Set(password).size < 4) points = Math.min(points, 1);

  const score = Math.max(
    0,
    Math.min(4, points - (password.length < MIN_PASSWORD_LENGTH ? 1 : 0)),
  ) as Strength["score"];
  return {
    score,
    label: ["Too weak", "Weak", "Fair", "Good", "Strong"][score],
  };
};

export const isAcceptablePassword = (password: string) =>
  checkPassword(password).every((c) => c.met);
