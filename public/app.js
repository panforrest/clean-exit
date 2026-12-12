// Client-side resize to ~1600px JPEG (keep ES2021-safe for Safari 16).
const MAX = 1600;

async function resize(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

document.getElementById('photo').addEventListener('change', async (e) => {
  const thumbs = document.getElementById('thumbs');
  for (const file of e.target.files) {
    const dataUrl = await resize(file);
    const img = new Image();
    img.src = dataUrl;
    thumbs.appendChild(img);
    // TODO(item 2): POST dataUrl to /api/analyze, then add result to the report.
  }
});
