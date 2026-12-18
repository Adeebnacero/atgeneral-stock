"use client";

import { useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";
import { PRODUCT_IMAGES_BUCKET, productImageUrl } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { addProductImage, deleteProductImage, makeMainImage } from "../actions";

type Photo = { id: string; storage_path: string };
const MAX_SIDE = 1600;

/** Shrinks a photo to at most 1600px on its longest side, as WebP (or JPEG where WebP isn't supported). */
async function shrink(file: File): Promise<{ blob: Blob; ext: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.85));
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp" };
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("encode");
  return { blob: jpeg, ext: "jpg" };
}

export function PhotoManager({ productId, photos, alt }: { productId: string; photos: Photo[]; alt: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(undefined);
    const supabase = createClient();
    const list = Array.from(files);
    for (const [i, file] of list.entries()) {
      setBusy(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
      try {
        const { blob, ext } = await shrink(file);
        const path = `${productId}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
        if (upErr) throw new Error(upErr.message);
        const res = await addProductImage(productId, path);
        if (res.error) throw new Error(res.error);
      } catch {
        setError(`Couldn't upload ${file.name}. Use a JPEG, PNG or WebP photo and try again.`);
        break;
      }
    }
    setBusy(undefined);
    if (input.current) input.current.value = "";
  }

  function run(fn: () => Promise<{ error?: string }>) {
    setError(undefined);
    start(async () => {
      const res = await fn();
      if (res.error) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {photos.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-panel2">
              <div className="relative aspect-square bg-hover">
                {/* eslint-disable-next-line @next/next/no-img-element -- photos come straight from storage, already resized */}
                <img src={productImageUrl(p.storage_path)} alt={i === 0 ? alt : `${alt}, photo ${i + 1}`} className="h-full w-full object-contain" loading="lazy" />
                {i === 0 ? <span className="absolute top-2 left-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-[#0b0c0d]">Main</span> : null}
              </div>
              <div className="flex items-center justify-between gap-1 px-2 py-1">
                {i > 0 ? (
                  <button type="button" disabled={pending} onClick={() => run(() => makeMainImage(p.id))} className="min-h-10 px-1 text-xs font-medium text-acct hover:underline">Make main</button>
                ) : <span />}
                <button type="button" disabled={pending} onClick={() => run(() => deleteProductImage(p.id))} className="min-h-10 px-1 text-xs font-medium text-neg hover:underline">Remove</button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-faint">No photos yet. The first photo is the main one, shown in lists and later on the website.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple className="sr-only" id="photo-input" onChange={(e) => upload(e.target.files)} />
        <label htmlFor="photo-input" className={buttonClass.secondary + " cursor-pointer" + (busy ? " pointer-events-none opacity-60" : "")}>
          {busy ?? "+ Add photos"}
        </label>
        <span className="text-xs text-faint">On your phone this opens the camera. Photos are resized before upload.</span>
      </div>
      {error ? <p role="alert" className="text-sm text-neg">{error}</p> : null}
    </div>
  );
}
