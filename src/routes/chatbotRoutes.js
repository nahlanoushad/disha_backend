import express from 'express';
import { sendChatMessage } from '../controllers/chatbotController.js';

const router = express.Router();

// Lightweight in-memory per-IP rate limiter (no external dependencies)
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_TRACKED_IPS = 1000;
const requestCounts = new Map();

const chatRateLimiter = (req, res, next) => {
  const now = Date.now();
  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';

  // Opportunistically purge expired entries when map grows large
  if (requestCounts.size >= MAX_TRACKED_IPS) {
    for (const [ip, record] of requestCounts.entries()) {
      if (now > record.resetAt) {
        requestCounts.delete(ip);
      }
    }
  }

  const current = requestCounts.get(clientIp);

  if (!current || now > current.resetAt) {
    requestCounts.set(clientIp, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS
    });
    return next();
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({
      status: 'fail',
      message: 'Too many messages sent. Please wait a moment before trying again.'
    });
  }

  current.count += 1;
  return next();
};

// Public AI chatbot endpoint (available on homepage and student portal)
router.post('/', chatRateLimiter, sendChatMessage);

export default router;

