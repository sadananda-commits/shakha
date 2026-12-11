// r2.ts - Cloudflare R2 helper (S3 compatible). Signs short-lived upload and view links.
// Versions are pinned on purpose: newer SDK builds add checksum headers that R2 rejects.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "npm:@aws-sdk/client-s3@3.614.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.614.0";

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Server setting ${name} is missing`);
  return v;
}

let _client: S3Client | null = null;
function client(): S3Client {
  if (!_client) {
    _client = new S3Client({
      region: "auto",
      endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env("R2_ACCESS_KEY_ID"),
        secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
      },
    });
  }
  return _client;
}

const bucket = () => env("R2_BUCKET");

export const UPLOAD_LINK_SECONDS = 300;   // browser has 5 minutes to start the upload
export const VIEW_LINK_SECONDS = 3600;    // photo links live for 1 hour

export function signUpload(key: string, contentType: string): Promise<string> {
  return getSignedUrl(
    client(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
    { expiresIn: UPLOAD_LINK_SECONDS },
  );
}

export function signView(key: string): Promise<string> {
  return getSignedUrl(
    client(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: VIEW_LINK_SECONDS },
  );
}

export async function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  try {
    const r = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: Number(r.ContentLength ?? 0), contentType: String(r.ContentType ?? "") };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string): Promise<void> {
  await client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
