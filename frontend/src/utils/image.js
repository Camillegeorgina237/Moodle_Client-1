// Réduit une image choisie par l'utilisateur en carré de `size` px (recadrage centré),
// encodée en WebP (JPEG si le navigateur ne sait pas faire du WebP), sous `maxBytes`.
// Le backend refuse au-delà de 64 Ko : la qualité baisse jusqu'à passer dessous.

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable-image")); };
    img.src = url;
  });

/** Taille réelle des octets d'une data URL base64 */
export const dataUrlBytes = (dataUrl) => {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.floor((base64.length * 3) / 4) - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
};

export async function resizeImageToDataUrl(file, { size = 256, maxBytes = 60 * 1024 } = {}) {
  if (!file?.type?.startsWith("image/")) throw new Error("not-an-image");
  const img = await loadImage(file);

  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  // WebP si possible (toDataURL renvoie du PNG quand le format n'est pas géré)
  const type = canvas.toDataURL("image/webp").startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
  for (let quality = 0.86; quality >= 0.4; quality -= 0.12) {
    const dataUrl = canvas.toDataURL(type, quality);
    if (dataUrlBytes(dataUrl) <= maxBytes) return dataUrl;
  }
  throw new Error("image-too-large");
}
