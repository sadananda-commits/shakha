// lib/media.ts - helpers shared by the gallery and document pages
import { callHssApi } from "@/lib/hssApi";

export type Auth = { userId: string } | { adminEmail: string };

// Same session keys the rest of the portal uses. A normal user wins over an admin session.
export function getAuth(): Auth | null {
  if (typeof window === "undefined") return null;
  const userId = window.localStorage.getItem("hss_user_id");
  if (userId) return { userId };
  const adminEmail = window.localStorage.getItem("hss_admin_email");
  if (adminEmail) return { adminEmail };
  return null;
}

// Shrinks a photo to at most `maxSide` pixels and saves it as JPEG.
export async function resizeImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process images");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not prepare the photo"))),
      "image/jpeg",
      quality,
    );
  });
}

// 1) ask the server for an upload link  2) send the photo straight to R2  3) tell the server it arrived
export async function uploadPhoto(auth: Auth, album: string, file: File, title: string): Promise<void> {
  const blob = await resizeImage(file);
  const link = await callHssApi<{ uploadUrl: string; key: string }>("getGalleryUploadUrl", {
    ...auth,
    album,
    contentType: "image/jpeg",
    size: blob.size,
  });

  const put = await fetch(link.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: blob,
  });
  if (!put.ok) {
    throw new Error(`Upload to storage failed (${put.status}). If this is a CORS error, check the R2 bucket CORS setting.`);
  }

  await callHssApi("confirmGalleryUpload", { ...auth, album, key: link.key, title });
}
