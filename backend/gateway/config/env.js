
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { cleanEnv, str, port, url, num, bool } from 'envalid';

// Load the backend .env file.
// Docker environment variables take precedence.
dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url))
});

const env = cleanEnv(process.env, {
  NODE_ENV: str({
    choices: ['development', 'test', 'production'],
    default: 'development'
  }),

  PORT: port({
    default: 8000
  }),

  FRONTEND_ORIGIN: str({
    default: '*'
  }),

  TRUST_PROXY: bool({
    default: false
  }),

  SHUTDOWN_TIMEOUT_MS: num({
    default: 10000
  }),

  READ_SERVICE_URL: url({
    default: 'http://localhost:8001'
  }),

  WRITE_SERVICE_URL: url({
    default: 'http://localhost:8002'
  }),

  // Internal key forwarded by the Gateway to backend services.
  INTERNAL_SERVICE_KEY: str({
    default: ''
  })
});

export default env;
