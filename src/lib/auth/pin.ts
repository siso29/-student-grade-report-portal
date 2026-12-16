import { chmodSync, existsSync, mkdirSync, openSync, closeSync, writeSync } from "node:fs";
import { randomInt } from "node:crypto";
import { dirname, join, parse } from "node:path";

/**
 * Unambiguous alphanumeric alphabet (excludes 0/O, 1/I/L) for student
 * temporary PINs so printed/messaged codes are easy to enter accurately.
 */
const PIN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const DEFAULT_PIN_LENGTH = 8;

export interface InitialPinRecord {
  readonly studentId: string;
  readonly fullName: string;
  readonly temporaryPin: string;
}

/**
 * Generates a cryptographically random temporary PIN that never matches the
 * student's ID.
 */
export function generateTemporaryPin(
  studentId: string,
  length = DEFAULT_PIN_LENGTH
): string {
  if (length < 6 || length > 32) {
    throw new Error("Temporary PIN length must be between 6 and 32.");
  }

  const normalizedId = studentId.trim().toUpperCase();

  for (let attempt = 0; attempt < 10; attempt += 1) {
    let pin = "";
    for (let index = 0; index < length; index += 1) {
      pin += PIN_ALPHABET[randomInt(0, PIN_ALPHABET.length)];
    }

    if (pin !== normalizedId && !normalizedId.includes(pin)) {
      return pin;
    }
  }

  throw new Error("Failed to generate a distinct temporary PIN.");
}

function escapeCsvCell(value: string): string {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

/**
 * Formats newly provisioned student temporary PINs as CSV.
 */
export function formatInitialPinsCsv(
  records: readonly InitialPinRecord[]
): string {
  const header = "studentId,fullName,temporaryPin";
  const rows = records.map((record) =>
    [
      escapeCsvCell(record.studentId),
      escapeCsvCell(record.fullName),
      escapeCsvCell(record.temporaryPin),
    ].join(",")
  );

  return [header, ...rows, ""].join("\n");
}

function writeExclusiveRestrictedFile(filePath: string, content: string): void {
  const fd = openSync(filePath, "wx", 0o600);
  try {
    writeSync(fd, content, 0, "utf8");
  } finally {
    closeSync(fd);
  }

  try {
    chmodSync(filePath, 0o600);
  } catch {
    // Best-effort on platforms with ACLs where chmod mode bits are limited.
  }
}

/**
 * Persists newly provisioned temporary PINs to `private-data/initial-pins.csv`
 * without ever overwriting an existing PIN file.
 *
 * - Returns `null` when `records` is empty (no file created).
 * - Uses exclusive file creation (`wx`) with `0o600` permissions.
 * - If `targetPath` already exists, writes to a timestamped sibling file so
 *   previously generated PINs are never overwritten or lost.
 */
export function writeProtectedInitialPinsCsv(
  targetPath: string,
  records: readonly InitialPinRecord[],
  now: Date = new Date()
): string | null {
  if (records.length === 0) {
    return null;
  }

  mkdirSync(dirname(targetPath), { recursive: true, mode: 0o700 });

  const content = formatInitialPinsCsv(records);

  if (!existsSync(targetPath)) {
    writeExclusiveRestrictedFile(targetPath, content);
    return targetPath;
  }

  const parsed = parse(targetPath);
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  let candidate = join(parsed.dir, `${parsed.name}-${stamp}${parsed.ext}`);
  let suffix = 1;

  while (existsSync(candidate)) {
    candidate = join(
      parsed.dir,
      `${parsed.name}-${stamp}-${suffix}${parsed.ext}`
    );
    suffix += 1;
  }

  writeExclusiveRestrictedFile(candidate, content);
  return candidate;
}
