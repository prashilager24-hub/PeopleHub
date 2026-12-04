import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { sendError } from '../utils/response';

type Target = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, target: Target = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const errors = formatZodErrors(result.error);
      sendError(res, readable(result.error), 422, errors);
      return;
    }
    // Replace req[target] with parsed (coerced/defaulted) data
    (req as unknown as Record<string, unknown>)[target] = result.data;
    next();
  };
}

function formatZodErrors(error: ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_root';
    if (!out[key]) out[key] = [];
    out[key].push(issue.message);
  }
  return out;
}

/** "Achieved must be 0 or more. Period: choose a valid option." — what the screens show the person */
function readable(error: ZodError): string {
  const label = (path: (string | number)[]) => {
    const k = String(path[path.length - 1] ?? '');
    if (!k || /^\d+$/.test(k)) return 'A value';
    const words = k.replace(/Id$/, ' ID').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/ id$/, ' ID');
    return words.charAt(0).toUpperCase() + words.slice(1);
  };
  const say = (msg: string) => {
    let m = /greater than or equal to (-?[\d.]+)/i.exec(msg); if (m) return `must be ${m[1]} or more`;
    m = /less than or equal to (-?[\d.]+)/i.exec(msg); if (m) return `must be ${m[1]} or less`;
    if (/expected number, received nan/i.test(msg)) return 'must be a number';
    if (/^required$/i.test(msg) || /received undefined/i.test(msg)) return 'is required';
    if (/invalid enum value/i.test(msg)) return 'has a value that is not allowed';
    if (/array must contain at least/i.test(msg)) return 'needs at least one row';
    return msg.charAt(0).toLowerCase() + msg.slice(1);
  };
  const parts = [...new Set(error.issues.map((i) => `${label(i.path)} ${say(i.message)}`))].slice(0, 3);
  return parts.length ? `${parts.join('. ')}.` : 'Please check the fields and try again.';
}
