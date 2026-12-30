import express from 'express';
import {
    portfolioChatController,
    pritikaPortfolioChatController,
} from '../controllers/public.controller.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Public chat endpoints (rate-limited, no auth required)
router.post('/chat', aiRateLimiter, portfolioChatController);
router.post('/pritika/chat', aiRateLimiter, pritikaPortfolioChatController);

export default router;
