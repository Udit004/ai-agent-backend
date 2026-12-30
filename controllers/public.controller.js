import {
    runPortfolioChat,
    runPritikaPortfolioChat,
} from '../ai/services/public.service.js';

const FORBIDDEN_CLIENT_FIELDS = ['system', 'systemPrompt', 'history', 'messages'];

export function validateChatPayload(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { valid: false, error: 'Invalid request body', response: 'Please provide a valid JSON object.' };
    }

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
        if (field in body && body[field] !== undefined) {
            return {
                valid: false,
                error: 'Forbidden client field',
                response: 'Client-supplied system instructions or conversation history are not accepted.',
            };
        }
    }

    const message = body.message;
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
        return {
            valid: false,
            error: 'Message is required',
            response: 'Please provide a message to chat with me!',
        };
    }

    if (message.length > 2000) {
        return {
            valid: false,
            error: 'Message too long',
            response: 'Your message is too long. Please keep it under 2000 characters.',
        };
    }

    const sessionId = body.sessionId;
    if (sessionId !== undefined && (typeof sessionId !== 'string' || sessionId.length > 128)) {
        return {
            valid: false,
            error: 'Invalid sessionId',
            response: 'Invalid session identifier.',
        };
    }

    return { valid: true, message, sessionId };
}

const createPortfolioChatController = (runChatFn, ownerName, fallbackEmail) => async (req, res) => {
    const abortController = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) {
            abortController.abort(new Error('Client disconnected'));
        }
    };
    req.on('close', onClose);
    res.on('close', onClose);

    try {
        const validation = validateChatPayload(req.body);
        if (!validation.valid) {
            return res.status(400).json({
                error: validation.error,
                response: validation.response,
            });
        }

        const aiResponse = await runChatFn(validation.message, validation.sessionId, {
            abortSignal: abortController.signal,
        });

        if (abortController.signal.aborted || res.writableEnded) {
            return;
        }

        return res.status(200).json({ response: aiResponse });
    } catch (error) {
        if (abortController.signal.aborted || res.writableEnded) {
            return;
        }
        console.error(`${ownerName} portfolio chat controller error:`, error);
        res.status(500).json({
            error: 'Internal Server Error',
            response: `I'm having trouble connecting right now. Please try again later or contact ${ownerName} at ${fallbackEmail}!`,
        });
    } finally {
        req.off('close', onClose);
        res.off('close', onClose);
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
