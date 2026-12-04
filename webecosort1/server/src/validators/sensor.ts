
import { z } from 'zod';

export const sensorReadingSchema = z.object({
  binId: z.string().min(1),

  waste: z.object({
    classId: z.union([z.string(), z.number()]),
    className: z.string(),
    confidence: z.number().min(0).max(1),
  }),

  fillLevels: z.object({
    dry: z.number().int().min(0).max(100),
    wet: z.number().int().min(0).max(100),
    metal: z.number().int().min(0).max(100),
    ewaste: z.number().int().min(0).max(100),
  }),

  timestamp: z.string().datetime({ offset: true }).optional(),
});
