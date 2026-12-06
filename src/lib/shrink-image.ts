/**
 * Reduces a photo in the browser before it is uploaded: phone photos weigh several MB, and the upload request has a size limit.
 * Only PNG and JPEG are touched, and only when they are larger than `above` bytes; anything else (PDF, small files, a failed decode)
 * is returned unchanged so the server decides. The result is always a JPEG on a white background.
 */
export async function shrinkImage(file: File, maxSide: number, { quality = 0.86, above = 0 }: { quality?: number; above?: number } = {}): Promise<File> {
  if (!/^image\/(jpeg|png)$/.test(file.type) || file.size <= above || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "foto"}.jpg`, { type: "image/jpeg" });
  } catch { return file; }
}
