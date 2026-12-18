/**
 * Client-side cryptographic helpers & safe URL parsers
 */

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const hashArray = Array.from(new Uint8Array(derivedBits));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (!password || !salt || !expectedHash) return false;
  const computed = await hashPassword(password, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Validates and normalizes external or uploaded media URLs.
 * Blocks javascript:, vbscript:, data:text/html, etc.
 */
export function sanitizeMediaUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Allow safe uploaded data URIs strictly for images and PDFs
  if (
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:application/pdf;base64,')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('data:image/svg+xml;')) {
    const lower = trimmed.toLowerCase();
    if (!lower.includes('<script') && !/on[a-z]+\s*=/.test(lower)) {
      return trimmed;
    }
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export interface ParsedMediaLink {
  kind: 'audio' | 'youtube' | 'drive' | 'link' | 'none';
  originalUrl: string;
  embedUrl?: string;
}

export function parseMediaLink(rawUrl: string): ParsedMediaLink {
  const cleanUrl = sanitizeMediaUrl(rawUrl);
  if (!cleanUrl) return { kind: 'none', originalUrl: '' };

  try {
    const u = new URL(cleanUrl);
    const host = u.hostname.toLowerCase();
    const pathname = u.pathname.toLowerCase();

    // Direct audio file or Firebase Storage audio
    if (
      /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(pathname) ||
      (host.includes('firebasestorage.googleapis.com') && /\.(mp3|wav|ogg|m4a)/i.test(cleanUrl))
    ) {
      return { kind: 'audio', originalUrl: cleanUrl, embedUrl: cleanUrl };
    }

    // YouTube
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      let videoId = '';
      if (host.includes('youtu.be')) {
        videoId = u.pathname.replace('/', '').split('/')[0];
      } else if (u.searchParams.get('v')) {
        videoId = u.searchParams.get('v') || '';
      } else if (u.pathname.includes('/embed/')) {
        videoId = u.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'youtube',
          originalUrl: cleanUrl,
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        };
      }
      return { kind: 'youtube', originalUrl: cleanUrl };
    }

    // Google Drive
    if (host.includes('drive.google.com')) {
      const match = cleanUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idParam = u.searchParams.get('id');
      const fileId = match?.[1] || idParam || '';
      if (fileId && /^[a-zA-Z0-9_-]+$/.test(fileId)) {
        return {
          kind: 'drive',
          originalUrl: cleanUrl,
          embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        };
      }
      return { kind: 'drive', originalUrl: cleanUrl };
    }

    return { kind: 'link', originalUrl: cleanUrl };
  } catch {
    return { kind: 'none', originalUrl: '' };
  }
}

export function getSheetPreviewUrl(rawUrl: string, type: 'none' | 'image' | 'pdf' | 'link'): string {
  const clean = sanitizeMediaUrl(rawUrl);
  if (!clean || type === 'none') return '';
  if (clean.includes('drive.google.com')) {
    const match = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match?.[1]) {
      return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  }
  return clean;
}
