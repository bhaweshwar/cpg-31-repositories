import { Router } from 'express';
import { addReading, getBin, listBins } from '../controllers/binsController.js';
import { requireAdmin } from '../middleware/auth.js';

export const binRoutes = Router();
import { requirePiApiKey } from '../middleware/requirePiApiKey.js';

binRoutes.post('/:binId/readings', requirePiApiKey, addReading); // Raspberry Pi service-to-service endpoint; use an API key in production.
binRoutes.get('/', requireAdmin, listBins);
binRoutes.get('/:binId', requireAdmin, getBin);
