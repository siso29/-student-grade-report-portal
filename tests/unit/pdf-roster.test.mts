import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type * as RosterModule from "../../src/lib/pdf/roster";
import type * as RosterFileModule from "../../src/lib/pdf/roster-file";

const require = createRequire(import.meta.url);
const {
  EXPECTED_CLASS_SIZE,
  normalizeStudentId,
  parseRosterCsv,
  parseRosterPages,
} = require("../../src/lib/pdf/roster.ts") as typeof RosterModule;
const {
  ROSTER_PDF_FILENAMES,
  resolveExistingRosterPdfPath,
} = require("../../src/lib/pdf/roster-file.ts") as typeof RosterFileModule;

test("normalizeStudentId uppercases and strips whitespace", () => {
  assert.equal(normalizeStudentId("  rmd 15003 "), "RMD15003");
  assert.equal(normalizeStudentId("rmd/15003"), "RMD-15003");
});

test("parseRosterPages extracts students across table column layouts including RMD15003", () => {
  const result = parseRosterPages([
    {
      pageNumber: 1,
      text: [
        "Software Engineering Internship Payment 2019",
        "No.  Full Name                      Student ID    Amount",
        "1    ABEL TESFAYE BEKELE            RMD15001      1500",
        "2    RMD 15002                      BETELHEM DAWIT",
        "3    ISAK SHEREFEDIN MOHAMMED       RMD15003      1500",
      ].join("\n"),
    },
  ]);

  assert.equal(result.issues.length, 0);
  assert.equal(result.duplicates.length, 0);
  assert.deepEqual(result.students, [
    { studentId: "RMD15001", fullName: "ABEL TESFAYE BEKELE" },
    { studentId: "RMD15002", fullName: "BETELHEM DAWIT" },
    { studentId: "RMD15003", fullName: "ISAK SHEREFEDIN MOHAMMED" },
  ]);
  assert.ok(
    result.warnings.some((w) => w.includes(`Expected ${EXPECTED_CLASS_SIZE}`))
  );
  assert.equal(
    result.warnings.some((w) => w.includes("RMD15003")),
    false
  );
});

test("parseRosterPages flags conflicting duplicate student IDs", () => {
  const result = parseRosterPages([
    {
      pageNumber: 1,
      text: [
        "1  ABEL TESFAYE    RMD15001",
        "2  OTHER STUDENT   RMD15001",
      ].join("\n"),
    },
  ]);

  assert.equal(result.duplicates.length, 1);
  assert.equal(result.duplicates[0].studentId, "RMD15001");
  assert.deepEqual(result.duplicates[0].names, [
    "ABEL TESFAYE",
    "OTHER STUDENT",
  ]);
});

test("parseRosterCsv validates headers and extracts students", () => {
  const bad = parseRosterCsv("id,name\nRMD15003,ISAK");
  assert.equal(bad.issues.length, 1);

  const ok = parseRosterCsv(
    "studentId,fullName\nrmd15003,ISAK SHEREFEDIN MOHAMMED\nRMD15001,ABEL TESFAYE"
  );
  assert.equal(ok.issues.length, 0);
  assert.equal(ok.students.length, 2);
  assert.equal(ok.students[0].studentId, "RMD15003");
});

test("resolveExistingRosterPdfPath supports the two-space original roster filename", () => {
  const dir = mkdtempSync(join(tmpdir(), "roster-filename-"));

  try {
    const twoSpaceName = "SE Internship Payment 2019  - Address 1.pdf";
    const singleSpaceName = "SE Internship Payment 2019 - Address 1.pdf";

    assert.equal(ROSTER_PDF_FILENAMES[0], twoSpaceName);
    assert.equal(resolveExistingRosterPdfPath(dir), join(dir, twoSpaceName));

    writeFileSync(join(dir, singleSpaceName), "single");
    assert.equal(resolveExistingRosterPdfPath(dir), join(dir, singleSpaceName));

    writeFileSync(join(dir, twoSpaceName), "double");
    assert.equal(resolveExistingRosterPdfPath(dir), join(dir, twoSpaceName));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
