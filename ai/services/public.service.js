import { createLLMClient } from '../llm/geminiAIClient.js';
import { modelConfig } from '../llm/modelConfig.js';
import { getSystemPrompt } from '../prompts/public_prompts/portfolioPrompt.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { llmRequestsTotal, llmRequestDurationSeconds } from '../../observability/metrics.js';

const buildPortfolioMessages = (message) => [
    new SystemMessage(getSystemPrompt(message)),
    new HumanMessage(message)
];

const extractChunkText = (chunk) => {
    if (!chunk) return '';
    if (typeof chunk.content === 'string') return chunk.content;
    if (Array.isArray(chunk.content)) {
        return chunk.content
            .map((part) => (typeof part === 'string' ? part : part?.text || ''))
            .join('');
    }
    return '';
};

export const mapPortfolioError = (error) => {
    if (error.message?.includes('API key')) {
        return 'API configuration issue. Please contact the developer to fix the API setup.';
    }
    if (error.message?.includes('403')) {
        return 'API access issue. The API key might need proper permissions or billing setup.';
    }
    if (error.message?.includes('404')) {
        return 'API endpoint issue. The service might be temporarily unavailable.';
    }
    if (error.message?.includes('429')) {
        return 'Rate limit exceeded. Please try again later.';
    }
    if (error.message?.includes('SAFETY')) {
        return 'Response was blocked by safety filters. Please rephrase your message.';
    }
    return "I'm having trouble connecting right now. Feel free to ask me anything else, or you can reach out to Udit directly at rajankumart266@gmail.com!";
};

export const runPortfolioChat = async (message) => {
    const endTimer = llmRequestDurationSeconds.startTimer({
        provider: 'google',
        model: modelConfig.model,
        operation: 'invoke',
    });
    try {
        const llm = createLLMClient();
        const response = await llm.invoke(buildPortfolioMessages(message));
        llmRequestsTotal.inc({ provider: 'google', model: modelConfig.model, operation: 'invoke', status: 'ok' });
        endTimer();
        return response.content;
    } catch (error) {
        llmRequestsTotal.inc({ provider: 'google', model: modelConfig.model, operation: 'invoke', status: 'error' });
        endTimer();
        console.error('Error in portfolio chat:', error);
        return mapPortfolioError(error);
    }
};

export const streamPortfolioChat = async (message, onChunk) => {
    const endTimer = llmRequestDurationSeconds.startTimer({
        provider: 'google',
        model: modelConfig.model,
        operation: 'stream',
    });
    try {
        const llm = createLLMClient();
        const stream = await llm.stream(buildPortfolioMessages(message));
        let fullResponse = '';

        for await (const chunk of stream) {
            const text = extractChunkText(chunk);
            if (!text) continue;
            fullResponse += text;
            if (onChunk) {
                onChunk(text);
            }
        }

        llmRequestsTotal.inc({ provider: 'google', model: modelConfig.model, operation: 'stream', status: 'ok' });
        endTimer();
        return fullResponse;
    } catch (error) {
        llmRequestsTotal.inc({ provider: 'google', model: modelConfig.model, operation: 'stream', status: 'error' });
        endTimer();
        throw error;
    }
};