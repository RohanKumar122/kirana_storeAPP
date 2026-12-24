import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const parse = (schema, data) => schema.parse(data ?? {});

export function errorHandler(err, req, res, _next) {
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    return res.status(400).json({ error: `${issue.path.join('.') || 'input'}: ${issue.message}` });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Upload is too large' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body' });
  if (/unique|duplicate key/i.test(err.message)) return res.status(409).json({ error: 'This record already exists' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' }); // never leak internals
}
