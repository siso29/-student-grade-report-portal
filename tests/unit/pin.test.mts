import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type * as CryptoModule from "../../src/lib/auth/crypto";
import type * as PinModule from "../../src/lib/auth/pin";

const require = createRequire(import.meta.url);
const {
  DEFAULT_PIN_LENGTH,
  formatInitialPinsCsv,
  generateTemporaryPin,
  writeProtectedInitialPinsCsv,
} = require("../../src/lib/auth/pin.ts") as typeof PinModule;
const { hashPassword, verifyPassword } = require(
  "../../src/lib/auth/crypto.ts"
) as typeof CryptoModule;

test("generateTemporaryPin produces random PINs distinct from studentId that hash/verify", async () => {
  const seen = new Set<string>();

  for (let index = 0; index < 30; index += 1) {
    const studentId = `RMD150${String(index).padStart(2, "0")}`;
    const pin = generateTemporaryPin(studentId);
    assert.equal(pin.length, DEFAULT_PIN_LENGTH);
    assert.notEqual(pin, studentId);
    assert.equal(seen.has(pin), false);
    seen.add(pin);
  }

  const samplePin = generateTemporaryPin("RMD15003");
  const hash = await hashPassword(samplePin);
  assert.equal(await verifyPassword(samplePin, hash), true);
  assert.equal(await verifyPassword("RMD15003", hash), false);
});

test("writeProtectedInitialPinsCsv creates no file when there are no new accounts", () => {
  const dir = mkdtempSync(join(tmpdir(), "pin-empty-"));
  try {
    const target = join(dir, "initial-pins.csv");
    const written = writeProtectedInitialPinsCsv(target, []);
    assert.equal(written, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("writeProtectedInitialPinsCsv never overwrites an existing initial-pins.csv", () => {
  const dir = mkdtempSync(join(tmpdir(), "pin-protect-"));
  try {
    const target = join(dir, "initial-pins.csv");
    const firstBatch = [
      {
        studentId: "RMD15001",
        fullName: "First Student",
        temporaryPin: "AB23CD45",
      },
    ];
    const secondBatch = [
      {
        studentId: "RMD15003",
        fullName: "ISAK SHEREFEDIN MOHAMMED",
        temporaryPin: "XY67ZW89",
      },
    ];

    const firstPath = writeProtectedInitialPinsCsv(target, firstBatch);
    assert.equal(firstPath, target);
    const originalContent = readFileSync(target, "utf8");
    assert.equal(originalContent, formatInitialPinsCsv(firstBatch));

    const secondPath = writeProtectedInitialPinsCsv(
      target,
      secondBatch,
      new Date("2026-12-16T09:30:00.000Z")
    );
    assert.ok(secondPath);
    assert.notEqual(secondPath, target);

    // Original initial-pins.csv must remain completely untouched.
    assert.equal(readFileSync(target, "utf8"), originalContent);
    assert.equal(readFileSync(secondPath, "utf8"), formatInitialPinsCsv(secondBatch));

    // Pre-existing file created externally must also never be overwritten.
    const externalTarget = join(dir, "existing.csv");
    writeFileSync(externalTarget, "keep-me");
    const thirdPath = writeProtectedInitialPinsCsv(
      externalTarget,
      secondBatch,
      new Date("2026-12-16T09:31:00.000Z")
    );
    assert.ok(thirdPath);
    assert.notEqual(thirdPath, externalTarget);
    assert.equal(readFileSync(externalTarget, "utf8"), "keep-me");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
