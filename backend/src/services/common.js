import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';

export const FEATURES = ['delivery', 'upi_payment', 'barcode_scanner', 'custom_products', 'insights', 'whatsapp', 'qr_poster', 'staff_access'];
export const SHOP_TYPES = ['kirana', 'vegetable', 'fruit', 'dairy', 'bakery'];

export const text = (max, min = 1) => z.string().trim().min(min).max(max);
export const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit mobile number');
export const email = z.string().trim().toLowerCase().pipe(z.email().max(160));
export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');
export const paise = z.int().min(0).max(100_000_00);
export const id = z.coerce.number().int().positive();
export const barcode = z.string().regex(/^\d{6,14}$/, 'Barcode must be 6 to 14 digits');

export const toList = (json) => {
  try { return JSON.parse(json); } catch { return []; }
};

export const likeTerm = (q) => `%${String(q).toLowerCase().replace(/[\\%_]/g, '')}%`;

export function searchProducts(query, q) {
  if (!q) return query;
  const term = likeTerm(q);
  return query.where((w) =>
    w
      .whereRaw('lower(p.name) like ?', [term])
      .orWhereRaw('lower(p.brand) like ?', [term])
      .orWhere('p.name_hi', 'like', term)
      .orWhere('p.barcode', String(q)));
}

const IMAGE_TYPES = [
  { ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { ext: 'webp', test: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
];

// Accepts a data URL, checks the real file signature, stores it under a random name.
export async function saveImage(dataUrl) {
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!match) throw new HttpError(400, 'Upload a JPG, PNG or WebP photo');
  const bytes = Buffer.from(match[1], 'base64');
  if (bytes.length > 1_000_000) throw new HttpError(413, 'Photo must be under 1 MB');
  const type = IMAGE_TYPES.find((t) => t.test(bytes));
  if (!type) throw new HttpError(400, 'That file is not a valid image');
  const name = `${crypto.randomUUID()}.${type.ext}`;
  await fs.mkdir(config.uploadDir, { recursive: true });
  await fs.writeFile(path.join(config.uploadDir, name), bytes);
  return `/uploads/${name}`;
}

const IST = 330 * 60_000; // India has no daylight saving

export const istDayStart = (ms) => Math.floor((ms + IST) / 86400_000) * 86400_000 - IST;

// Pickup time slots for today and tomorrow, in Indian time.
export function makeSlots(shop, now = Date.now()) {
  const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  const step = shop.slot_minutes * 60_000;
  const slots = [];
  for (let day = 0; day < 2; day++) {
    const base = istDayStart(now) + day * 86400_000;
    const end = base + minutes(shop.close_time) * 60_000;
    for (let t = base + minutes(shop.open_time) * 60_000; t + step <= end; t += step) {
      if (t >= now + 15 * 60_000) slots.push(t);
    }
  }
  return slots;
}
