import express from 'express';
import {
    portfolioChatController,
    pritikaPortfolioChatController,
} from '../controllers/public.controller.js';

const router = express.Router();

// Public chat endpoints (no auth required)
router.post('/chat', portfolioChatController);
router.post('/pritika/chat', pritikaPortfolioChatController);

export default router;
