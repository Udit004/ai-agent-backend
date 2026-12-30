import {
    runPortfolioChat,
    runPritikaPortfolioChat,
} from '../ai/services/public.service.js';

const createPortfolioChatController = (runChatFn, ownerName, fallbackEmail) => async (req, res) => {
    try {
        const message = req.body.message;

        if (!message || typeof message !== 'string' || message.trim().length === 0) {
            return res.status(400).json({
                error: 'Message is required',
                response: 'Please provide a message to chat with me!'
            });
        }

        if (message.length > 2000) {
            return res.status(400).json({
                error: 'Message too long',
                response: 'Your message is too long. Please keep it under 2000 characters.'
            });
        }

        const sessionId = req.body.sessionId;
        const aiResponse = await runChatFn(message, sessionId);
        return res.status(200).json({ response: aiResponse });
    } catch (error) {
        console.error(`${ownerName} portfolio chat controller error:`, error);
        res.status(500).json({
            error: 'Internal Server Error',
            response: `I'm having trouble connecting right now. Please try again later or contact ${ownerName} at ${fallbackEmail}!`
        });
    }
};

export const portfolioChatController = createPortfolioChatController(
    runPortfolioChat,
    'Udit',
    'rajankumart266@gmail.com'
);

export const pritikaPortfolioChatController = createPortfolioChatController(
    runPritikaPortfolioChat,
    'Pritika',
    'pritikakumaree96@gmail.com'
);
