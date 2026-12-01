import type { KVNamespace, R2Bucket } from "@cloudflare/workers-types";
import { MAX_AVATAR_BYTES, MAX_COVER_BYTES, MAX_GALLERY_BYTES } from "../config/constants";
import { randomBytesBase64Url, randomUuid } from "../lib/crypto";
import { badRequest, notFound } from "../lib/errors";
import { nowIso } from "../lib/time";
import { assertValidImageBytes, processUploadImage } from "./images";

export type UploadKind = "avatar" | "cover" | "gallery";

export interface PendingUploadMeta {
  uploadId: string;
  userId: string;
  kind: UploadKind;
  objectKey: string;
  createdAt: string;
}

export async function createSignedUpload(
  kv: KVNamespace,
  input: { userId: string; kind: UploadKind; appUrl: string }
): Promise<{ uploadId: string; uploadToken: string; uploadUrl: string; expiresInSec: number }> {
  const uploadId = randomUuid();
  const uploadToken = randomBytesBase64Url(24);
  const objectKey = `uploads/${input.kind}/${input.userId}/${uploadId}.bin`;
  const meta: PendingUploadMeta = {
    uploadId,
    userId: input.userId,
    kind: input.kind,
    objectKey,
    createdAt: nowIso()
  };

  const expiresInSec = 600;
  await kv.put(`upload:pending:${uploadToken}`, JSON.stringify(meta), {
    expirationTtl: expiresInSec
  });

  const cleanBase = input.appUrl.replace(/\/+$/, "");
  return {
    uploadId,
    uploadToken,
    uploadUrl: `${cleanBase}/api/v1/uploads/direct/${encodeURIComponent(uploadToken)}`,
    expiresInSec
  };
}

export async function putDirectUploadBytes(
  bucket: R2Bucket,
  kv: KVNamespace,
  uploadToken: string,
  rawBuffer: ArrayBuffer
): Promise<{ objectKey: string; contentType: string }> {
  const rawMeta = await kv.get(`upload:pending:${uploadToken}`);
  if (!rawMeta) {
    throw badRequest("Invalid or expired upload token");
  }
  const meta = JSON.parse(rawMeta) as PendingUploadMeta;
  const maxBytes =
    meta.kind === "avatar"
      ? MAX_AVATAR_BYTES
      : meta.kind === "cover"
        ? MAX_COVER_BYTES
        : MAX_GALLERY_BYTES;

  const bytes = new Uint8Array(rawBuffer);
  const mime = assertValidImageBytes(bytes, maxBytes);
  const processed = await processUploadImage(bytes, mime);
  const finalKey = meta.objectKey.replace(/\.bin$/, `.${processed.extension}`);

  await bucket.put(finalKey, processed.body, {
    httpMetadata: {
      contentType: processed.contentType,
      cacheControl:
        meta.kind === "avatar" ? "public, max-age=3600" : "public, max-age=31536000, immutable"
    }
  });

  await kv.put(
    `upload:staged:${meta.uploadId}`,
    JSON.stringify({
      ...meta,
      objectKey: finalKey,
      contentType: processed.contentType
    }),
    { expirationTtl: 900 }
  );
  await kv.delete(`upload:pending:${uploadToken}`);

  return { objectKey: finalKey, contentType: processed.contentType };
}

export async function confirmUpload(
  kv: KVNamespace,
  input: { uploadId: string; userId: string }
): Promise<{ url: string; objectKey: string }> {
  const raw = await kv.get(`upload:staged:${input.uploadId}`);
  if (!raw) {
    throw badRequest("Upload not found or already confirmed");
  }
  const staged = JSON.parse(raw) as PendingUploadMeta & { contentType: string };
  if (staged.userId !== input.userId) {
    throw badRequest("Upload does not belong to current user");
  }
  await kv.delete(`upload:staged:${input.uploadId}`);
  return {
    objectKey: staged.objectKey,
    url: `/cdn/${staged.objectKey}`
  };
}

export async function getCdnObject(
  bucket: R2Bucket,
  key: string
): Promise<{ body: unknown; contentType: string; cacheControl: string }> {
  const cleanKey = key.replace(/^\/+/, "");
  if (!cleanKey || cleanKey.includes("..")) {
    throw notFound("Asset not found");
  }
  const obj = await bucket.get(cleanKey);
  if (!obj || !obj.body) {
    throw notFound("Asset not found");
  }
  const contentType = obj.httpMetadata?.contentType ?? "application/octet-stream";
  const cacheControl =
    obj.httpMetadata?.cacheControl ??
    (cleanKey.startsWith("uploads/avatar/")
      ? "public, max-age=3600"
      : "public, max-age=31536000, immutable");

  return {
    body: obj.body,
    contentType,
    cacheControl
  };
}
