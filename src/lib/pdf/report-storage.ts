import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

import { STUDENT_ID_PATTERN } from "@/lib/admin/student-validation";
import { resolveSafeReportPath } from "@/lib/pdf/grade-report-splitter";
import type { PdfManifest } from "@/lib/pdf/pipeline";
import { normalizeStudentId } from "@/lib/pdf/roster";

export type ReportStorageProvider = "local" | "r2" | "supabase";

export interface R2StorageConfig {
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly bucketName: string;
}

export interface SupabaseStorageConfig {
  readonly url: string;
  readonly secretKey: string;
  readonly bucketName: string;
}

export interface S3LikeClient {
  send(command: unknown): Promise<unknown>;
}

export interface SupabaseStorageBucketLike {
  download(path: string): Promise<{
    data: Blob | Uint8Array | null;
    error: unknown;
  }>;
  exists(path: string): Promise<{
    data: boolean;
    error: unknown;
  }>;
}

export interface SupabaseStorageClientLike {
  storage: {
    from(bucket: string): SupabaseStorageBucketLike;
  };
}

export interface ReportStorage {
  readManifest(): Promise<PdfManifest | null>;
  reportExists(studentId: string): Promise<boolean>;
  readReportPdf(studentId: string): Promise<Uint8Array | null>;
}

export class ReportStorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportStorageConfigError";
  }
}

export class ReportStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportStorageError";
  }
}

export const REPORT_MANIFEST_OBJECT_KEY = "reports/manifest.json";

export function isValidPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

/**
 * Parses JSON manifest content safely, returning null when malformed.
 */
export function parseReportManifestJson(raw: string): PdfManifest | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PdfManifest>;
    if (!parsed || !Array.isArray(parsed.entries)) {
      return null;
    }

    return parsed as PdfManifest;
  } catch {
    return null;
  }
}

/**
 * Constructs a strictly scoped R2 object key from an authenticated student ID.
 * Rejects path traversal segments, slashes, or invalid identifiers.
 */
export function buildSafeReportObjectKey(studentId: string): string {
  const trimmed = studentId.trim();
  if (/[/\\]|\.\./.test(trimmed)) {
    throw new ReportStorageError("Unsafe student identifier for report key.");
  }

  const normalized = normalizeStudentId(trimmed);
  if (!STUDENT_ID_PATTERN.test(normalized)) {
    throw new ReportStorageError("Invalid student identifier for report key.");
  }

  return `reports/${normalized}.pdf`;
}

/**
 * Reads the explicit storage provider setting (`"local"`, `"r2"`, or `"supabase"`).
 * Defaults to `"local"` only when `REPORT_STORAGE_PROVIDER` is unset.
 */
export function parseReportStorageProvider(
  env: Record<string, string | undefined> = process.env
): ReportStorageProvider {
  const raw = env.REPORT_STORAGE_PROVIDER?.trim().toLowerCase();
  if (!raw) {
    return "local";
  }

  if (raw === "local" || raw === "r2" || raw === "supabase") {
    return raw;
  }

  throw new ReportStorageConfigError(
    "Invalid REPORT_STORAGE_PROVIDER. Expected 'local', 'r2', or 'supabase'."
  );
}

/**
 * Validates server-only Supabase Storage configuration from environment variables.
 * Never includes secret values in thrown errors.
 */
export function parseSupabaseConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): SupabaseStorageConfig {
  const urlRaw = env.SUPABASE_URL?.trim() ?? "";
  const secretKey = env.SUPABASE_SECRET_KEY?.trim() ?? "";
  const bucketName = env.SUPABASE_STORAGE_BUCKET?.trim() ?? "";

  const missing: string[] = [];
  if (!urlRaw) missing.push("SUPABASE_URL");
  if (!secretKey) missing.push("SUPABASE_SECRET_KEY");
  if (!bucketName) missing.push("SUPABASE_STORAGE_BUCKET");

  if (missing.length > 0) {
    throw new ReportStorageConfigError(
      `Missing required Supabase storage configuration: ${missing.join(", ")}.`
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlRaw);
  } catch {
    throw new ReportStorageConfigError(
      "SUPABASE_URL must be a valid https:// URL."
    );
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.username.length > 0 ||
    parsedUrl.password.length > 0
  ) {
    throw new ReportStorageConfigError(
      "SUPABASE_URL must be an https:// URL without embedded credentials."
    );
  }

  if (/\s/.test(secretKey)) {
    throw new ReportStorageConfigError(
      "SUPABASE_SECRET_KEY must not contain whitespace."
    );
  }

  if (/[\s/]/.test(bucketName)) {
    throw new ReportStorageConfigError(
      "SUPABASE_STORAGE_BUCKET must not contain whitespace or slashes."
    );
  }

  return {
    url: parsedUrl.origin,
    secretKey,
    bucketName,
  };
}

/**
 * Validates server-only Cloudflare R2 configuration from environment variables.
 * Never includes secret values in thrown errors.
 */
export function parseR2ConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): R2StorageConfig {
  const endpointRaw = env.R2_ENDPOINT?.trim() ?? "";
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucketName = env.R2_BUCKET_NAME?.trim() ?? "";

  const missing: string[] = [];
  if (!endpointRaw) missing.push("R2_ENDPOINT");
  if (!accessKeyId) missing.push("R2_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("R2_SECRET_ACCESS_KEY");
  if (!bucketName) missing.push("R2_BUCKET_NAME");

  if (missing.length > 0) {
    throw new ReportStorageConfigError(
      `Missing required R2 configuration: ${missing.join(", ")}.`
    );
  }

  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpointRaw);
  } catch {
    throw new ReportStorageConfigError(
      "R2_ENDPOINT must be a valid https:// URL."
    );
  }

  if (
    parsedEndpoint.protocol !== "https:" ||
    parsedEndpoint.username.length > 0 ||
    parsedEndpoint.password.length > 0
  ) {
    throw new ReportStorageConfigError(
      "R2_ENDPOINT must be an https:// URL without embedded credentials."
    );
  }

  if (/[\s/]/.test(bucketName)) {
    throw new ReportStorageConfigError(
      "R2_BUCKET_NAME must not contain whitespace or slashes."
    );
  }

  return {
    endpoint: parsedEndpoint.origin,
    accessKeyId,
    secretAccessKey,
    bucketName,
  };
}

/**
 * Local filesystem adapter backed by `private-data/reports/`.
 */
export function createLocalReportStorage(reportsDir: string): ReportStorage {
  return {
    async readManifest(): Promise<PdfManifest | null> {
      const manifestPath = join(reportsDir, "manifest.json");
      if (!existsSync(manifestPath)) {
        return null;
      }

      return parseReportManifestJson(readFileSync(manifestPath, "utf8"));
    },

    async reportExists(studentId: string): Promise<boolean> {
      let reportPath: string;
      try {
        reportPath = resolveSafeReportPath(reportsDir, studentId);
      } catch {
        return false;
      }

      return existsSync(reportPath);
    },

    async readReportPdf(studentId: string): Promise<Uint8Array | null> {
      let reportPath: string;
      try {
        reportPath = resolveSafeReportPath(reportsDir, studentId);
      } catch {
        return null;
      }

      if (!existsSync(reportPath)) {
        return null;
      }

      const bytes = readFileSync(reportPath);
      return isValidPdfBytes(bytes) ? bytes : null;
    },
  };
}

function isObjectNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as {
    name?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };

  return (
    record.name === "NoSuchKey" ||
    record.name === "NotFound" ||
    record.Code === "NoSuchKey" ||
    record.$metadata?.httpStatusCode === 404
  );
}

async function readBodyBytes(body: unknown): Promise<Uint8Array | null> {
  if (!body) {
    return null;
  }

  if (body instanceof Uint8Array) {
    return body;
  }

  if (
    typeof body === "object" &&
    "transformToByteArray" in body &&
    typeof (body as { transformToByteArray?: unknown }).transformToByteArray ===
      "function"
  ) {
    return (
      body as { transformToByteArray(): Promise<Uint8Array> }
    ).transformToByteArray();
  }

  if (
    typeof body === "object" &&
    Symbol.asyncIterator in body &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[
      Symbol.asyncIterator
    ] === "function"
  ) {
    const chunks: Uint8Array[] = [];
    let total = 0;

    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      const part =
        typeof chunk === "string"
          ? new TextEncoder().encode(chunk)
          : new Uint8Array(chunk);
      chunks.push(part);
      total += part.byteLength;
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const part of chunks) {
      merged.set(part, offset);
      offset += part.byteLength;
    }
    return merged;
  }

  return null;
}

/**
 * Private Cloudflare R2 storage adapter using the S3-compatible API.
 * Never returns public/presigned URLs or exposes storage credentials.
 */
export function createR2ReportStorage(
  config: R2StorageConfig,
  client?: S3LikeClient
): ReportStorage {
  const s3: S3LikeClient =
    client ??
    new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

  return {
    async readManifest(): Promise<PdfManifest | null> {
      try {
        const response = (await s3.send(
          new GetObjectCommand({
            Bucket: config.bucketName,
            Key: REPORT_MANIFEST_OBJECT_KEY,
          })
        )) as { Body?: unknown };

        const bytes = await readBodyBytes(response?.Body);
        if (!bytes) {
          return null;
        }

        return parseReportManifestJson(new TextDecoder().decode(bytes));
      } catch (error) {
        if (isObjectNotFoundError(error)) {
          return null;
        }
        throw new ReportStorageError("Unable to read report manifest from storage.");
      }
    },

    async reportExists(studentId: string): Promise<boolean> {
      let key: string;
      try {
        key = buildSafeReportObjectKey(studentId);
      } catch {
        return false;
      }

      try {
        await s3.send(
          new HeadObjectCommand({
            Bucket: config.bucketName,
            Key: key,
          })
        );
        return true;
      } catch (error) {
        if (isObjectNotFoundError(error)) {
          return false;
        }
        throw new ReportStorageError("Unable to check report availability.");
      }
    },

    async readReportPdf(studentId: string): Promise<Uint8Array | null> {
      let key: string;
      try {
        key = buildSafeReportObjectKey(studentId);
      } catch {
        return null;
      }

      try {
        const response = (await s3.send(
          new GetObjectCommand({
            Bucket: config.bucketName,
            Key: key,
          })
        )) as { Body?: unknown };

        const bytes = await readBodyBytes(response?.Body);
        if (!bytes || !isValidPdfBytes(bytes)) {
          return null;
        }

        return bytes;
      } catch (error) {
        if (isObjectNotFoundError(error)) {
          return null;
        }
        throw new ReportStorageError("Unable to retrieve report from storage.");
      }
    },
  };
}

function isSupabaseObjectNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as {
    name?: unknown;
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
    message?: unknown;
    error?: unknown;
  };

  if (
    record.code === "NoSuchKey" ||
    record.name === "NoSuchKey" ||
    record.status === 404 ||
    record.statusCode === "404" ||
    record.statusCode === 404
  ) {
    return true;
  }

  // Older Supabase Storage API responses occasionally surface missing objects as HTTP 400 + not_found.
  if (record.status === 400 || record.statusCode === "400" || record.statusCode === 400) {
    const marker = `${String(record.error ?? "")} ${String(record.message ?? "")}`;
    return /\bnot_found\b|object not found|no such key/i.test(marker);
  }

  return false;
}

async function readSupabaseDownloadBytes(
  data: Blob | Uint8Array | null | undefined
): Promise<Uint8Array | null> {
  if (!data) {
    return null;
  }

  if (data instanceof Uint8Array) {
    return data;
  }

  if (typeof (data as Blob).arrayBuffer === "function") {
    return new Uint8Array(await (data as Blob).arrayBuffer());
  }

  return null;
}

/**
 * Private Supabase Storage adapter using the official Supabase JS SDK.
 * Never returns public/signed URLs or exposes project credentials.
 */
export function createSupabaseReportStorage(
  config: SupabaseStorageConfig,
  client?: SupabaseStorageClientLike
): ReportStorage {
  const supabase: SupabaseStorageClientLike =
    client ??
    (createClient(config.url, config.secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }) as unknown as SupabaseStorageClientLike);

  const bucket = supabase.storage.from(config.bucketName);

  return {
    async readManifest(): Promise<PdfManifest | null> {
      try {
        const { data, error } = await bucket.download(REPORT_MANIFEST_OBJECT_KEY);
        if (error) {
          if (isSupabaseObjectNotFoundError(error)) {
            return null;
          }
          throw new ReportStorageError(
            "Unable to read report manifest from storage."
          );
        }

        const bytes = await readSupabaseDownloadBytes(data);
        if (!bytes) {
          return null;
        }

        return parseReportManifestJson(new TextDecoder().decode(bytes));
      } catch (error) {
        if (error instanceof ReportStorageError) {
          throw error;
        }
        if (isSupabaseObjectNotFoundError(error)) {
          return null;
        }
        throw new ReportStorageError(
          "Unable to read report manifest from storage."
        );
      }
    },

    async reportExists(studentId: string): Promise<boolean> {
      let key: string;
      try {
        key = buildSafeReportObjectKey(studentId);
      } catch {
        return false;
      }

      try {
        const { data, error } = await bucket.exists(key);
        if (error) {
          if (isSupabaseObjectNotFoundError(error)) {
            return false;
          }
          throw new ReportStorageError("Unable to check report availability.");
        }

        return Boolean(data);
      } catch (error) {
        if (error instanceof ReportStorageError) {
          throw error;
        }
        if (isSupabaseObjectNotFoundError(error)) {
          return false;
        }
        throw new ReportStorageError("Unable to check report availability.");
      }
    },

    async readReportPdf(studentId: string): Promise<Uint8Array | null> {
      let key: string;
      try {
        key = buildSafeReportObjectKey(studentId);
      } catch {
        return null;
      }

      try {
        const { data, error } = await bucket.download(key);
        if (error) {
          if (isSupabaseObjectNotFoundError(error)) {
            return null;
          }
          throw new ReportStorageError("Unable to retrieve report from storage.");
        }

        const bytes = await readSupabaseDownloadBytes(data);
        if (!bytes || !isValidPdfBytes(bytes)) {
          return null;
        }

        return bytes;
      } catch (error) {
        if (error instanceof ReportStorageError) {
          throw error;
        }
        if (isSupabaseObjectNotFoundError(error)) {
          return null;
        }
        throw new ReportStorageError("Unable to retrieve report from storage.");
      }
    },
  };
}

/**
 * Instantiates the explicitly configured report storage adapter.
 */
export function createConfiguredReportStorage(options?: {
  readonly env?: Record<string, string | undefined>;
  readonly reportsDir?: string;
}): ReportStorage {
  const env = options?.env ?? process.env;
  const provider = parseReportStorageProvider(env);

  if (provider === "supabase") {
    return createSupabaseReportStorage(parseSupabaseConfigFromEnv(env));
  }

  if (provider === "r2") {
    return createR2ReportStorage(parseR2ConfigFromEnv(env));
  }

  return createLocalReportStorage(
    options?.reportsDir ?? join(process.cwd(), "private-data", "reports")
  );
}
