export const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const toPaise = (value) => Math.round(Number(value || 0) * 100);
export const fromPaise = (paise) => (paise ? String(paise / 100) : '');
export const qtyLabel = (qty, soldBy) => (soldBy === 'weight' ? (qty >= 1000 ? `${qty / 1000} kg` : `${qty} g`) : `× ${qty}`);
export const lineTotal = (price, qty, soldBy) => Math.round((price * qty) / (soldBy === 'weight' ? 1000 : 1));

const zone = 'Asia/Kolkata';
export const dateTime = (ms) =>
  new Date(ms).toLocaleString('en-IN', { timeZone: zone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const day = (ms) => new Date(ms).toLocaleDateString('en-IN', { timeZone: zone, day: 'numeric', month: 'short' });

export const STATUS = {
  placed: ['Waiting for shop', 'bg-amber-50 text-amber-800'],
  accepted: ['Packing', 'bg-sky-50 text-sky-800'],
  ready: ['Ready', 'bg-emerald-50 text-emerald-800'],
  out_for_delivery: ['On the way', 'bg-violet-50 text-violet-800'],
  completed: ['Completed', 'bg-stone-100 text-stone-700'],
  cancelled: ['Cancelled', 'bg-rose-50 text-rose-800'],
  rejected: ['Rejected', 'bg-rose-50 text-rose-800'],
};

export const FEATURE_LABELS = {
  delivery: 'Home delivery',
  upi_payment: 'UPI payment',
  barcode_scanner: 'Barcode scanner',
  custom_products: 'Own products',
  insights: 'Sales insights',
  whatsapp: 'WhatsApp',
  qr_poster: 'QR poster',
  staff_access: 'Worker access',
};

export const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// Shrinks a camera photo before upload so shops on slow networks can use it.
export async function shrinkImage(file, max = 800) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

// Shop types: keep in sync with SHOP_TYPES in backend/src/services/common.js.
export const SHOP_TYPES = [
  { value: 'kirana', label: 'Kirana', emoji: '🏪' },
  { value: 'vegetable', label: 'Vegetables', emoji: '🥕' },
  { value: 'fruit', label: 'Fruits', emoji: '🍎' },
  { value: 'dairy', label: 'Dairy & Sweets', emoji: '🥛' },
  { value: 'bakery', label: 'Bakery', emoji: '🥐' },
];
export const shopEmoji = (type) => SHOP_TYPES.find((t) => t.value === type)?.emoji || '🏪';
