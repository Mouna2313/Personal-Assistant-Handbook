"use client";

import { api, uploadFile } from "@/lib/api";
import { useAction, useLoad } from "@/lib/query";

export interface Photo {
  id: string;
  date: string;
  kind: "skin" | "body";
  url: string;
}

/** Scales a picture down to at most 1600 px and re-saves it as JPEG, so uploads stay small. */
export async function shrinkImage(file: File, maxSide = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("That picture could not be read."))), "image/jpeg", 0.85));
}

/** Uploads a picture and returns its file id and address. */
export async function uploadImage(file: File, maxSide?: number) {
  return uploadFile(await shrinkImage(file, maxSide));
}

export const usePhotos = () => useLoad<Photo[]>("photos", "/photos");

export const useAddPhoto = () =>
  useAction<{ file: File; date: string; kind: Photo["kind"] }, Photo>(async ({ file, date, kind }) => {
    const { id } = await uploadImage(file);
    return api<Photo>("/photos", { method: "POST", body: { fileId: id, date, kind } });
  }, ["photos"]);

export const useRemovePhoto = () => useAction<string, void>((id) => api(`/photos/${id}`, { method: "DELETE" }), ["photos"]);
