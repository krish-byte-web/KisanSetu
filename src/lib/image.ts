/**
 * Low-data friendly client-side image compression before uploading to backend.
 */
export async function compressImageFile(file: File, maxWidth = 1080, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas compression unavailable.'));
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const OFFLINE_DRAFT_KEY = 'ks_offline_listing_draft_v2';

export function saveOfflineDraft(draft: Record<string, any>) {
  localStorage.setItem(OFFLINE_DRAFT_KEY, JSON.stringify({ ...draft, savedAt: new Date().toISOString() }));
}

export function loadOfflineDraft(): Record<string, any> | null {
  try {
    const raw = localStorage.getItem(OFFLINE_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearOfflineDraft() {
  localStorage.removeItem(OFFLINE_DRAFT_KEY);
}
