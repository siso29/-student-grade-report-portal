import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import type * as ReportAccessModule from "../../src/lib/pdf/report-access";
import type * as ReportStorageModule from "../../src/lib/pdf/report-storage";

const require = createRequire(import.meta.url);

const {
  REPORT_MANIFEST_OBJECT_KEY,
  ReportStorageConfigError,
  ReportStorageError,
  buildSafeReportObjectKey,
  createConfiguredReportStorage,
  createLocalReportStorage,
  createR2ReportStorage,
  createSupabaseReportStorage,
  parseR2ConfigFromEnv,
  parseReportStorageProvider,
  parseSupabaseConfigFromEnv,
} = require("../../src/lib/pdf/report-storage.ts") as typeof ReportStorageModule;

const {
  getStudentReportMetadataFromStorage,
  resolveStudentReportAccessFromStorage,
} = require("../../src/lib/pdf/report-access.ts") as typeof ReportAccessModule;

function createFakeManifestJson() {
  return JSON.stringify({
    processedAt: "2026-04-12T10:00:00.000Z",
    rosterPdfName: "roster.pdf",
    gradeReportPdfName: "reports.pdf",
    totalRosterStudents: 2,
    matchedCount: 1,
    missingCount: 1,
    sourceTotalPages: 98,
    entries: [
      {
        studentId: "RMD15001",
        fullName: "TEST STUDENT ONE",
        hasReport: true,
        reportFileName: "RMD15001.pdf",
        pageNumber: 12,
        nameMatched: true,
        academicYear: "2025/2026",
        studyYear: 3,
        semester: "I",
      },
      {
        studentId: "RMD15003",
        fullName: "ISAK SHEREFEDIN MOHAMMED",
        hasReport: false,
        reportFileName: null,
        pageNumber: null,
        nameMatched: false,
        academicYear: "2025/2026",
        studyYear: 3,
        semester: "I",
      },
    ],
  });
}

test("storage provider parser defaults to local and validates explicit values", () => {
  assert.equal(parseReportStorageProvider({}), "local");
  assert.equal(parseReportStorageProvider({ REPORT_STORAGE_PROVIDER: "local" }), "local");
  assert.equal(parseReportStorageProvider({ REPORT_STORAGE_PROVIDER: " R2 " }), "r2");
  assert.equal(
    parseReportStorageProvider({ REPORT_STORAGE_PROVIDER: " Supabase " }),
    "supabase"
  );

  assert.throws(
    () => parseReportStorageProvider({ REPORT_STORAGE_PROVIDER: "s3-public" }),
    ReportStorageConfigError
  );
});

test("R2 config validation rejects incomplete or insecure env without leaking secrets", () => {
  const secretToken = "super-secret-r2-token-value";
  const accessKey = "secret-access-key-id-value";

  assert.throws(
    () =>
      parseR2ConfigFromEnv({
        R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
        R2_ACCESS_KEY_ID: accessKey,
        R2_SECRET_ACCESS_KEY: secretToken,
      }),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageConfigError);
      assert.ok(!err.message.includes(secretToken));
      assert.ok(!err.message.includes(accessKey));
      return true;
    }
  );

  assert.throws(
    () =>
      parseR2ConfigFromEnv({
        R2_ENDPOINT: `https://user:${secretToken}@example.r2.cloudflarestorage.com`,
        R2_ACCESS_KEY_ID: accessKey,
        R2_SECRET_ACCESS_KEY: secretToken,
        R2_BUCKET_NAME: "private-grade-reports",
      }),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageConfigError);
      assert.ok(!err.message.includes(secretToken));
      return true;
    }
  );

  assert.throws(
    () =>
      parseR2ConfigFromEnv({
        R2_ENDPOINT: "http://example.r2.cloudflarestorage.com",
        R2_ACCESS_KEY_ID: accessKey,
        R2_SECRET_ACCESS_KEY: secretToken,
        R2_BUCKET_NAME: "private-grade-reports",
      }),
    ReportStorageConfigError
  );

  assert.throws(
    () =>
      parseR2ConfigFromEnv({
        R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
        R2_ACCESS_KEY_ID: accessKey,
        R2_SECRET_ACCESS_KEY: secretToken,
        R2_BUCKET_NAME: "bad/bucket",
      }),
    ReportStorageConfigError
  );

  const parsed = parseR2ConfigFromEnv({
    R2_ENDPOINT: "https://account-id.r2.cloudflarestorage.com/some-extra-path",
    R2_ACCESS_KEY_ID: accessKey,
    R2_SECRET_ACCESS_KEY: secretToken,
    R2_BUCKET_NAME: "private-grade-reports",
  });

  assert.deepEqual(parsed, {
    endpoint: "https://account-id.r2.cloudflarestorage.com",
    accessKeyId: accessKey,
    secretAccessKey: secretToken,
    bucketName: "private-grade-reports",
  });
});

test("buildSafeReportObjectKey enforces normalized IDs and blocks traversal", () => {
  assert.equal(buildSafeReportObjectKey("rmd15001"), "reports/RMD15001.pdf");
  assert.equal(buildSafeReportObjectKey(" DDU1600669 "), "reports/DDU1600669.pdf");

  for (const invalid of [
    "",
    "../RMD15001",
    "..\\RMD15001",
    "reports/RMD15001",
    "RMD15001/extra",
    "RMD$15001",
    "RMD15001?token=1",
  ]) {
    assert.throws(() => buildSafeReportObjectKey(invalid), ReportStorageError);
  }
});

test("R2 storage reads manifest and authenticated student object key without exposing URLs or secrets", async () => {
  const samplePdf = Buffer.from("%PDF-1.4\n%fake-single-page-report\n");
  const manifestJson = createFakeManifestJson();
  const recordedCommands: Array<{ commandName: string; bucket?: string; key?: string }> =
    [];

  const config = {
    endpoint: "https://account-123.r2.cloudflarestorage.com",
    accessKeyId: "AKIA_FAKE_ACCESS_KEY_999",
    secretAccessKey: "SECRET_FAKE_R2_KEY_999",
    bucketName: "student-grade-private-bucket",
  };

  const fakeClient = {
    async send(command: unknown) {
      const cmd = command as {
        constructor: { name: string };
        input?: { Bucket?: string; Key?: string };
      };
      const commandName = cmd.constructor.name;
      const bucket = cmd.input?.Bucket;
      const key = cmd.input?.Key;
      recordedCommands.push({ commandName, bucket, key });

      if (commandName === "GetObjectCommand" && key === REPORT_MANIFEST_OBJECT_KEY) {
        return {
          Body: {
            async transformToByteArray() {
              return new Uint8Array(Buffer.from(manifestJson, "utf8"));
            },
          },
        };
      }

      if (commandName === "GetObjectCommand" && key === "reports/RMD15001.pdf") {
        return {
          Body: {
            async transformToByteArray() {
              return new Uint8Array(samplePdf);
            },
          },
        };
      }

      if (commandName === "HeadObjectCommand" && key === "reports/RMD15001.pdf") {
        return {};
      }

      const notFound = new Error("NoSuchKey");
      (notFound as Error & { name: string; $metadata: { httpStatusCode: number } }).name =
        "NoSuchKey";
      (notFound as Error & { $metadata: { httpStatusCode: number } }).$metadata = {
        httpStatusCode: 404,
      };
      throw notFound;
    },
  };

  const storage = createR2ReportStorage(config, fakeClient);

  const outcome = await resolveStudentReportAccessFromStorage(
    { studentId: "rmd15001", mustChangePassword: false, isActive: true },
    storage
  );

  assert.equal(outcome.status, "available");
  if (outcome.status === "available") {
    assert.deepEqual(Buffer.from(outcome.pdfBytes), samplePdf);
    assert.equal(
      outcome.downloadFilename,
      "RMD15001-grade-report-2025-2026-sem-I.pdf"
    );
    assert.equal(outcome.metadata.hasReport, true);
    assert.equal(outcome.metadata.academicYear, "2025/2026");

    const serialized = JSON.stringify({
      downloadFilename: outcome.downloadFilename,
      metadata: outcome.metadata,
    });
    assert.ok(!serialized.includes("cloudflarestorage.com"));
    assert.ok(!serialized.includes(config.bucketName));
    assert.ok(!serialized.includes(config.accessKeyId));
    assert.ok(!serialized.includes(config.secretAccessKey));
    assert.ok(!serialized.includes("http://") && !serialized.includes("https://"));
  }

  assert.deepEqual(recordedCommands, [
    {
      commandName: "GetObjectCommand",
      bucket: "student-grade-private-bucket",
      key: "reports/manifest.json",
    },
    {
      commandName: "GetObjectCommand",
      bucket: "student-grade-private-bucket",
      key: "reports/RMD15001.pdf",
    },
  ]);

  const meta = await getStudentReportMetadataFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: true },
    storage
  );
  assert.deepEqual(meta, {
    hasReport: true,
    academicYear: "2025/2026",
    studyYear: 3,
    semester: "I",
  });

  // Missing report (e.g. RMD15003) resolves to unavailable (-> HTTP 404 in route)
  const missingOutcome = await resolveStudentReportAccessFromStorage(
    { studentId: "RMD15003", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(missingOutcome.status, "unavailable");

  // Unknown key not in manifest also returns unavailable (NoSuchKey -> null)
  const missingKeyOutcome = await resolveStudentReportAccessFromStorage(
    { studentId: "DDU1600999", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(missingKeyOutcome.status, "unavailable");
});

test("unauthorized, password-change-required, and tampered IDs never retrieve objects from storage", async () => {
  let storageCalls = 0;
  const spyStorage = {
    async readManifest() {
      storageCalls += 1;
      return JSON.parse(createFakeManifestJson());
    },
    async reportExists() {
      storageCalls += 1;
      return true;
    },
    async readReportPdf() {
      storageCalls += 1;
      return new Uint8Array(Buffer.from("%PDF-1.4\n"));
    },
  };

  const unauth = await resolveStudentReportAccessFromStorage(null, spyStorage);
  assert.equal(unauth.status, "unauthenticated");
  assert.equal(storageCalls, 0);

  const inactive = await resolveStudentReportAccessFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: false },
    spyStorage
  );
  assert.equal(inactive.status, "unauthenticated");
  assert.equal(storageCalls, 0);

  const mustChange = await resolveStudentReportAccessFromStorage(
    { studentId: "RMD15001", mustChangePassword: true, isActive: true },
    spyStorage
  );
  assert.equal(mustChange.status, "password_change_required");
  assert.equal(storageCalls, 0);

  const metaBlocked = await getStudentReportMetadataFromStorage(
    { studentId: "RMD15001", mustChangePassword: true, isActive: true },
    spyStorage
  );
  assert.equal(metaBlocked.hasReport, false);
  assert.equal(storageCalls, 0);

  // Path traversal / tampered student ID never succeeds even via R2 client
  let r2GetCalls = 0;
  const r2Storage = createR2ReportStorage(
    {
      endpoint: "https://account-123.r2.cloudflarestorage.com",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      bucketName: "private-bucket",
    },
    {
      async send(command: unknown) {
        const cmd = command as {
          constructor: { name: string };
          input?: { Key?: string };
        };
        if (cmd.input?.Key === REPORT_MANIFEST_OBJECT_KEY) {
          return { Body: Buffer.from(createFakeManifestJson(), "utf8") };
        }
        r2GetCalls += 1;
        return { Body: Buffer.from("%PDF-1.4\n") };
      },
    }
  );

  for (const tamperedId of [
    "../RMD15001",
    "reports/RMD15001",
    "RMD15001/../../manifest",
  ]) {
    const tampered = await resolveStudentReportAccessFromStorage(
      { studentId: tamperedId, mustChangePassword: false, isActive: true },
      r2Storage
    );
    assert.equal(tampered.status, "unavailable");
  }
  assert.equal(r2GetCalls, 0);
});

test("R2 storage errors are sanitized and never leak credentials, endpoint, or bucket name", async () => {
  const config = {
    endpoint: "https://sensitive-account.r2.cloudflarestorage.com",
    accessKeyId: "SENSITIVE_ACCESS_KEY_123",
    secretAccessKey: "SENSITIVE_SECRET_KEY_456",
    bucketName: "sensitive-private-bucket",
  };

  const leakyErrorStorage = createR2ReportStorage(config, {
    async send() {
      throw new Error(
        `SignatureDoesNotMatch for accessKey=${config.accessKeyId} secret=${config.secretAccessKey} bucket=${config.bucketName} host=${config.endpoint}`
      );
    },
  });

  await assert.rejects(
    () => leakyErrorStorage.readManifest(),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageError);
      assert.ok(!err.message.includes(config.accessKeyId));
      assert.ok(!err.message.includes(config.secretAccessKey));
      assert.ok(!err.message.includes(config.bucketName));
      assert.ok(!err.message.includes(config.endpoint));
      return true;
    }
  );

  await assert.rejects(
    () => leakyErrorStorage.reportExists("RMD15001"),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageError);
      assert.ok(!err.message.includes(config.secretAccessKey));
      return true;
    }
  );

  await assert.rejects(
    () => leakyErrorStorage.readReportPdf("RMD15001"),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageError);
      assert.ok(!err.message.includes(config.secretAccessKey));
      return true;
    }
  );
});

test("local storage and configured factory preserve private-data/reports behavior", async () => {
  const workDir = mkdtempSync(join(tmpdir(), "report-storage-local-"));
  const reportsDir = join(workDir, "reports");
  mkdirSync(reportsDir, { recursive: true });

  try {
    writeFileSync(join(reportsDir, "manifest.json"), createFakeManifestJson(), "utf8");
    const samplePdf = Buffer.from("%PDF-1.4\n%local-student-report\n");
    writeFileSync(join(reportsDir, "RMD15001.pdf"), samplePdf);
    writeFileSync(join(reportsDir, "RMD15002.pdf"), "NOT A PDF", "utf8");

    const localStorage = createLocalReportStorage(reportsDir);
    assert.equal(await localStorage.reportExists("RMD15001"), true);
    assert.equal(await localStorage.reportExists("../RMD15001"), false);
    assert.equal(await localStorage.readReportPdf("RMD15002"), null);

    const configuredDefault = createConfiguredReportStorage({
      env: {},
      reportsDir,
    });
    const outcome = await resolveStudentReportAccessFromStorage(
      { studentId: "RMD15001", mustChangePassword: false, isActive: true },
      configuredDefault
    );
    assert.equal(outcome.status, "available");
    if (outcome.status === "available") {
      assert.deepEqual(Buffer.from(outcome.pdfBytes), samplePdf);
    }

    // Explicit R2 provider requires R2 credentials without silently falling back to local
    assert.throws(
      () =>
        createConfiguredReportStorage({
          env: { REPORT_STORAGE_PROVIDER: "r2" },
          reportsDir,
        }),
      ReportStorageConfigError
    );

    // Explicit Supabase provider requires Supabase credentials without falling back to local
    assert.throws(
      () =>
        createConfiguredReportStorage({
          env: { REPORT_STORAGE_PROVIDER: "supabase" },
          reportsDir,
        }),
      ReportStorageConfigError
    );

    const configuredSupabase = createConfiguredReportStorage({
      env: {
        REPORT_STORAGE_PROVIDER: "supabase",
        SUPABASE_URL: "https://example-project.supabase.co",
        SUPABASE_SECRET_KEY: "sb_secret_fake_unit_test_key",
        SUPABASE_STORAGE_BUCKET: "student-grade-reports",
      },
      reportsDir,
    });
    assert.equal(typeof configuredSupabase.readManifest, "function");
    assert.equal(typeof configuredSupabase.reportExists, "function");
    assert.equal(typeof configuredSupabase.readReportPdf, "function");
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("Supabase config validation rejects missing or insecure env without leaking secrets", () => {
  const secretKey = "sb_secret_never_leak_this_key_12345";

  assert.throws(
    () =>
      parseSupabaseConfigFromEnv({
        SUPABASE_URL: "https://example-project.supabase.co",
        SUPABASE_SECRET_KEY: secretKey,
      }),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageConfigError);
      assert.ok(err.message.includes("SUPABASE_STORAGE_BUCKET"));
      assert.ok(!err.message.includes(secretKey));
      return true;
    }
  );

  assert.throws(
    () =>
      parseSupabaseConfigFromEnv({
        SUPABASE_URL: `https://user:${secretKey}@example-project.supabase.co`,
        SUPABASE_SECRET_KEY: secretKey,
        SUPABASE_STORAGE_BUCKET: "student-grade-reports",
      }),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageConfigError);
      assert.ok(!err.message.includes(secretKey));
      return true;
    }
  );

  assert.throws(
    () =>
      parseSupabaseConfigFromEnv({
        SUPABASE_URL: "http://example-project.supabase.co",
        SUPABASE_SECRET_KEY: secretKey,
        SUPABASE_STORAGE_BUCKET: "student-grade-reports",
      }),
    ReportStorageConfigError
  );

  assert.throws(
    () =>
      parseSupabaseConfigFromEnv({
        SUPABASE_URL: "https://example-project.supabase.co",
        SUPABASE_SECRET_KEY: `${secretKey} extra`,
        SUPABASE_STORAGE_BUCKET: "student-grade-reports",
      }),
    (err: unknown) => {
      assert.ok(err instanceof ReportStorageConfigError);
      assert.ok(!err.message.includes(secretKey));
      return true;
    }
  );

  assert.throws(
    () =>
      parseSupabaseConfigFromEnv({
        SUPABASE_URL: "https://example-project.supabase.co",
        SUPABASE_SECRET_KEY: secretKey,
        SUPABASE_STORAGE_BUCKET: "bad/bucket",
      }),
    ReportStorageConfigError
  );

  const valid = parseSupabaseConfigFromEnv({
    SUPABASE_URL: "https://example-project.supabase.co/storage/v1",
    SUPABASE_SECRET_KEY: secretKey,
    SUPABASE_STORAGE_BUCKET: "student-grade-reports",
  });

  assert.deepEqual(valid, {
    url: "https://example-project.supabase.co",
    secretKey,
    bucketName: "student-grade-reports",
  });
});

test("Supabase storage reads manifest, checks existence, enforces object paths, and blocks invalid PDFs", async () => {
  const samplePdf = Buffer.from("%PDF-1.4\n%supabase-student-report\n");
  const otherPdf = Buffer.from("%PDF-1.4\n%other-student-report\n");
  const manifestJson = createFakeManifestJson();
  const recordedCalls: Array<{
    bucket: string;
    op: "download" | "exists";
    path: string;
  }> = [];

  const config = {
    url: "https://example-project.supabase.co",
    secretKey: "sb_secret_unit_test_key_999",
    bucketName: "student-grade-reports",
  };

  const fakeSupabaseClient: ReportStorageModule.SupabaseStorageClientLike = {
    storage: {
      from(bucket: string) {
        return {
          async download(path: string) {
            recordedCalls.push({ bucket, op: "download", path });

            if (path === REPORT_MANIFEST_OBJECT_KEY) {
              return {
                data: new Blob([manifestJson], { type: "application/json" }),
                error: null,
              };
            }

            if (path === "reports/RMD15001.pdf") {
              return {
                data: new Blob([samplePdf], { type: "application/pdf" }),
                error: null,
              };
            }

            if (path === "reports/RMD15002.pdf") {
              return {
                data: new Blob([otherPdf], { type: "application/pdf" }),
                error: null,
              };
            }

            if (path === "reports/DDU1600888.pdf") {
              return {
                data: new Blob(["<html>Not a PDF</html>"], { type: "text/html" }),
                error: null,
              };
            }

            return {
              data: null,
              error: {
                name: "StorageApiError",
                status: 400,
                statusCode: "404",
                code: "NoSuchKey",
                message: "Object not found",
              },
            };
          },

          async exists(path: string) {
            recordedCalls.push({ bucket, op: "exists", path });

            if (path === "reports/RMD15001.pdf") {
              return { data: true, error: null };
            }

            return {
              data: false,
              error: {
                name: "StorageApiError",
                status: 404,
                statusCode: "404",
                code: "NoSuchKey",
                message: "Object not found",
              },
            };
          },
        };
      },
    },
  };

  const storage = createSupabaseReportStorage(config, fakeSupabaseClient);

  // Authenticated student receives only their own PDF and no URLs/secrets
  const outcome = await resolveStudentReportAccessFromStorage(
    { studentId: "rmd15001", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(outcome.status, "available");
  if (outcome.status === "available") {
    assert.deepEqual(Buffer.from(outcome.pdfBytes), samplePdf);
    assert.equal(
      outcome.downloadFilename,
      "RMD15001-grade-report-2025-2026-sem-I.pdf"
    );

    const serialized = JSON.stringify({
      downloadFilename: outcome.downloadFilename,
      metadata: outcome.metadata,
    });
    assert.ok(!serialized.includes("supabase.co"));
    assert.ok(!serialized.includes(config.bucketName));
    assert.ok(!serialized.includes(config.secretKey));
    assert.ok(!serialized.includes("http://") && !serialized.includes("https://"));
  }

  // Only RMD15001's path and manifest were fetched; RMD15002 was never accessed
  assert.deepEqual(recordedCalls, [
    {
      bucket: "student-grade-reports",
      op: "download",
      path: "reports/manifest.json",
    },
    {
      bucket: "student-grade-reports",
      op: "download",
      path: "reports/RMD15001.pdf",
    },
  ]);

  // Metadata check uses exists() on the authenticated student's object path
  const meta = await getStudentReportMetadataFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: true },
    storage
  );
  assert.deepEqual(meta, {
    hasReport: true,
    academicYear: "2025/2026",
    studyYear: 3,
    semester: "I",
  });
  assert.equal(await storage.reportExists("RMD15003"), false);

  // Missing report (RMD15003) returns unavailable (-> 404 in route)
  const missingOutcome = await resolveStudentReportAccessFromStorage(
    { studentId: "RMD15003", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(missingOutcome.status, "unavailable");

  // Missing object not listed in manifest also returns unavailable
  const notFoundOutcome = await resolveStudentReportAccessFromStorage(
    { studentId: "DDU1600999", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(notFoundOutcome.status, "unavailable");

  // Invalid non-%PDF- content returns unavailable
  const invalidPdfOutcome = await resolveStudentReportAccessFromStorage(
    { studentId: "DDU1600888", mustChangePassword: false, isActive: true },
    storage
  );
  assert.equal(invalidPdfOutcome.status, "unavailable");

  // Traversal / invalid student IDs never call Supabase download/exists
  const callsBeforeTraversal = recordedCalls.length;
  for (const invalidId of [
    "",
    "../RMD15001",
    "..\\RMD15001",
    "reports/RMD15001",
    "RMD15001/../../manifest",
    "RMD$15001",
  ]) {
    assert.equal(await storage.reportExists(invalidId), false);
    assert.equal(await storage.readReportPdf(invalidId), null);
    const tampered = await resolveStudentReportAccessFromStorage(
      { studentId: invalidId, mustChangePassword: false, isActive: true },
      storage
    );
    assert.equal(tampered.status, "unavailable");
  }
  const callsAfterTraversal = recordedCalls
    .slice(callsBeforeTraversal)
    .filter((entry) => entry.path !== REPORT_MANIFEST_OBJECT_KEY);
  assert.equal(callsAfterTraversal.length, 0);
});

test("Supabase storage handles missing manifest and rejects unauthorized access without storage calls", async () => {
  const samplePdf = Buffer.from("%PDF-1.4\n%no-manifest-pdf\n");
  let remoteCalls = 0;

  const missingManifestStorage = createSupabaseReportStorage(
    {
      url: "https://example-project.supabase.co",
      secretKey: "sb_secret_unit_test_key_999",
      bucketName: "student-grade-reports",
    },
    {
      storage: {
        from() {
          return {
            async download(path: string) {
              remoteCalls += 1;
              if (path === REPORT_MANIFEST_OBJECT_KEY) {
                return {
                  data: null,
                  error: {
                    status: 400,
                    error: "not_found",
                    message: "Object not found",
                  },
                };
              }
              return {
                data: new Blob([samplePdf], { type: "application/pdf" }),
                error: null,
              };
            },
            async exists() {
              remoteCalls += 1;
              return { data: true, error: null };
            },
          };
        },
      },
    }
  );

  // Unauthenticated, inactive, and password-change-pending students never hit Supabase
  assert.equal(
    (await resolveStudentReportAccessFromStorage(null, missingManifestStorage)).status,
    "unauthenticated"
  );
  assert.equal(
    (
      await resolveStudentReportAccessFromStorage(
        { studentId: "RMD15001", mustChangePassword: false, isActive: false },
        missingManifestStorage
      )
    ).status,
    "unauthenticated"
  );
  assert.equal(
    (
      await resolveStudentReportAccessFromStorage(
        { studentId: "RMD15001", mustChangePassword: true, isActive: true },
        missingManifestStorage
      )
    ).status,
    "password_change_required"
  );
  assert.equal(remoteCalls, 0);

  // Missing manifest returns null and still serves valid student PDFs with null term metadata
  assert.equal(await missingManifestStorage.readManifest(), null);
  const outcome = await resolveStudentReportAccessFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: true },
    missingManifestStorage
  );
  assert.equal(outcome.status, "available");
  if (outcome.status === "available") {
    assert.deepEqual(Buffer.from(outcome.pdfBytes), samplePdf);
    assert.equal(outcome.metadata.academicYear, null);
    assert.equal(outcome.metadata.studyYear, null);
    assert.equal(outcome.metadata.semester, null);
    assert.equal(outcome.downloadFilename, "RMD15001-grade-report.pdf");
  }
});

test("Supabase API failures are sanitized and never leak secret key, URL, or bucket name", async () => {
  const config = {
    url: "https://sensitive-project.supabase.co",
    secretKey: "sb_secret_sensitive_token_789",
    bucketName: "sensitive-student-grade-reports",
  };

  const failingStorage = createSupabaseReportStorage(config, {
    storage: {
      from() {
        return {
          async download() {
            return {
              data: null,
              error: {
                status: 403,
                code: "InvalidJWT",
                message: `Forbidden for url=${config.url} key=${config.secretKey} bucket=${config.bucketName}`,
              },
            };
          },
          async exists() {
            throw new Error(
              `Network failure talking to ${config.url} with ${config.secretKey} on ${config.bucketName}`
            );
          },
        };
      },
    },
  });

  for (const op of [
    () => failingStorage.readManifest(),
    () => failingStorage.reportExists("RMD15001"),
    () => failingStorage.readReportPdf("RMD15001"),
  ]) {
    await assert.rejects(op, (err: unknown) => {
      assert.ok(err instanceof ReportStorageError);
      assert.ok(!err.message.includes(config.secretKey));
      assert.ok(!err.message.includes(config.url));
      assert.ok(!err.message.includes(config.bucketName));
      return true;
    });
  }
});
