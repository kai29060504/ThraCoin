"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const MAX_SIDE = 800;

/** Shrinks a photo in the browser, so that uploads are small and carry no location data. */
async function shrink(file: File): Promise<File> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white"; // Replaces transparency, which JPEG does not have.
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
  if (!blob) throw new Error("Could not convert the picture");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export function PhotoInput({ label }: { label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const form = input.current?.form;
    const clear = () => {
      setPreview(undefined);
      setError(undefined);
    };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function choose(field: HTMLInputElement) {
    const file = field.files?.[0];
    setPreview(undefined);
    setError(undefined);
    if (!file) return;
    field.setCustomValidity("Please wait for the photo to be prepared.");
    try {
      const small = await shrink(file);
      const files = new DataTransfer();
      files.items.add(small);
      field.files = files.files;
      setPreview(URL.createObjectURL(small));
    } catch {
      field.value = "";
      setError("This picture can't be used. Try a JPG or PNG.");
    }
    field.setCustomValidity("");
  }

  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        ref={input}
        type="file"
        name="photo"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => choose(event.currentTarget)}
        className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-2"
      />
      {error && <span role="alert" className="text-red-700">{error}</span>}
      {preview && (
        <Image
          src={preview}
          alt="Chosen photo"
          width={96}
          height={96}
          unoptimized
          className="mt-2 size-24 rounded-md object-cover"
        />
      )}
    </label>
  );
}
