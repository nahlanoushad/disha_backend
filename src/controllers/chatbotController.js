import { generateChatResponse } from '../services/geminiService.js';

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_LENGTH = 10;
const ALLOWED_ROLES = new Set(['user', 'assistant']);

/**
 * Send a message to the DISHA AI Chatbot
 * POST /api/chat
 */
export const sendChatMessage = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { message, history } = body;

    // Validate current message
    if (typeof message !== 'string') {
      return res.status(400).json({
        status: 'fail',
        message: 'Message must be a non-empty string.'
      });
    }

    const trimmedMessage = message.trim();

    if (!trimmedMessage) {
      return res.status(400).json({
        status: 'fail',
        message: 'Message cannot be empty.'
      });
    }

    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        status: 'fail',
        message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
      });
    }

    // Validate optional history array
    let sanitizedHistory = [];

    if (history !== undefined) {
      if (!Array.isArray(history)) {
        return res.status(400).json({
          status: 'fail',
          message: 'History must be an array of messages.'
        });
      }

      const validatedHistory = [];

      for (let i = 0; i < history.length; i += 1) {
        const entry = history[i];

        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          return res.status(400).json({
            status: 'fail',
            message: `Invalid history entry at index ${i}. Each entry must be an object with role and text.`
          });
        }

        if (typeof entry.role !== 'string' || !ALLOWED_ROLES.has(entry.role)) {
          return res.status(400).json({
            status: 'fail',
            message: `Invalid role in history entry at index ${i}. Only "user" and "assistant" are allowed.`
          });
        }

        if (typeof entry.text !== 'string') {
          return res.status(400).json({
            status: 'fail',
            message: `History entry text at index ${i} must be a non-empty string.`
          });
        }

        const trimmedText = entry.text.trim();

        if (!trimmedText) {
          return res.status(400).json({
            status: 'fail',
            message: `History entry text at index ${i} cannot be empty.`
          });
        }

        if (trimmedText.length > MAX_MESSAGE_LENGTH) {
          return res.status(400).json({
            status: 'fail',
            message: `History entry text at index ${i} cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
          });
        }

        validatedHistory.push({
          role: entry.role,
          text: trimmedText
        });
      }

      // Limit history sent to Gemini to the last 10 messages
      sanitizedHistory = validatedHistory.slice(-MAX_HISTORY_LENGTH);
    }

    const result = await generateChatResponse({
      message: trimmedMessage,
      history: sanitizedHistory
    });

    if (result?.status === 'available' && typeof result.reply === 'string' && result.reply.trim()) {
      return res.status(200).json({
        status: 'success',
        data: {
          reply: result.reply,
          modelUsed: result.modelUsed,
          generatedAt: result.generatedAt
        }
      });
    }

    if (result?.status === 'unavailable') {
      return res.status(503).json({
        status: 'error',
        message: result.reply || 'The DISHA AI Assistant is currently unavailable. Please try again later.'
      });
    }

    return res.status(502).json({
      status: 'error',
      message: result?.reply || 'Sorry, I am having trouble answering right now. Please try again in a moment.'
    });
  } catch {
    console.error('[Chatbot Controller] Unexpected error handling chat request.');
    return res.status(500).json({
      status: 'error',
      message: 'An unexpected error occurred while processing your message. Please try again later.'
    });
  }
};

