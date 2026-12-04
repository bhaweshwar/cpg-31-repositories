
import { Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'crypto';

export function requirePiApiKey(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const expectedKey = process.env.PI_API_KEY;
  const providedKey = req.header('x-api-key');

  if (!expectedKey) {
    return res.status(500).json({
      message: 'Device API key is not configured.'
    });
  }

  if (!providedKey) {
    return res.status(401).json({
      message: 'Missing API key.'
    });
  }

  const expectedHash = createHash('sha256')
    .update(expectedKey)
    .digest();

  const providedHash = createHash('sha256')
    .update(providedKey)
    .digest();

  if (!timingSafeEqual(expectedHash, providedHash)) {
    return res.status(403).json({
      message: 'Invalid API key.'
    });
  }

  next();
}
