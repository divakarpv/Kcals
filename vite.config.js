import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { handleAuthAndAccountRoutes } from './server/accountRoutes.mjs';
import { handleAiRoutes } from './server/assistantRoutes.mjs';
import { handleFeedbackRoutes } from './server/feedbackRoutes.mjs';
import { handleFoodCatalogRoutes } from './server/foodCatalogRoutes.mjs';

function attachAiMiddleware(middlewares, rootDir) {
  middlewares.use(async (req, res, next) => {
    try {
      const handledAuth = await handleAuthAndAccountRoutes(req, res, rootDir);
      if (handledAuth) return;
      const handledAi = await handleAiRoutes(req, res, rootDir);
      if (handledAi) return;
      const handledFeedback = await handleFeedbackRoutes(req, res, rootDir);
      if (handledFeedback) return;
      const handledCatalog = await handleFoodCatalogRoutes(req, res, rootDir);
      if (handledCatalog) return;
    } catch (e) {
      res.statusCode = e.status || 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: e.message || 'Server middleware error' }));
      return;
    }

    next();
  });
}

function geminiProxyPlugin() {
  return {
    name: 'caloriekerala-gemini-proxy',
    configureServer(server) {
      attachAiMiddleware(server.middlewares, server.config.root);
    },
    configurePreviewServer(server) {
      attachAiMiddleware(server.middlewares, server.config.root);
    },
  };
}

export default defineConfig({
  plugins: [react(), geminiProxyPlugin()],
});
