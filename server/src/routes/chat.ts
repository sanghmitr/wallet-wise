import { Router } from 'express';
import type { DataStore } from '../lib/data-store.js';
import { chatRequestSchema } from '../schemas/domain.js';
import { createAssistant } from '../services/ai/assistant.js';

export function createChatRouter(store: DataStore, defaultUserId: string, assistant = createAssistant()) {
  const router = Router();

  router.post('/', async (request, response, next) => {
    try {
      const userId = request.userId || defaultUserId;
      const payload = chatRequestSchema.parse(request.body);
      const { message, ...options } = payload;
      const result = await assistant(store, userId, message, options);
      response.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
