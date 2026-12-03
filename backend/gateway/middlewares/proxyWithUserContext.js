
import { createProxyMiddleware } from 'http-proxy-middleware';
import env from '../config/env.js';

function proxyWithUserContext(target) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,

    // Preserve the original URL, including /read or /write.
    pathRewrite: (path, req) => req.originalUrl,

    on: {
      proxyReq(proxyReq, req) {
        if (req.user?.id) {
          proxyReq.setHeader('x-user-id', req.user.id);
        }

        if (req.user?.email) {
          proxyReq.setHeader('x-user-email', req.user.email);
        }

        if (req.id) {
          proxyReq.setHeader('x-request-id', req.id);
        }

        // Add this only when the internal key is configured.
        if (env.INTERNAL_SERVICE_KEY) {
          proxyReq.setHeader(
            'x-internal-service-key',
            env.INTERNAL_SERVICE_KEY
          );
        }

        if (req.headers.authorization) {
          proxyReq.setHeader(
            'authorization',
            req.headers.authorization
          );
        }
      },

      error(error, req, res) {
        req.log.error(
          {
            err: error,
            requestId: req.id,
            target
          },
          'Gateway proxy request failed'
        );

        if (!res.headersSent) {
          res.status(502).json({
            success: false,
            message: 'Bad gateway. Target service unavailable.',
            requestId: req.id
          });
        }
      }
    }
  });
}

export default proxyWithUserContext;
