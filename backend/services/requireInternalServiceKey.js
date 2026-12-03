import crypto from 'node:crypto';

function requireInternalServiceKey(req, res, next) {
  const expectedKey = process.env.INTERNAL_SERVICE_KEY;
  const receivedKey = req.get('x-internal-service-key');

  if (!expectedKey) {
    return res.status(503).json({
      success: false,
      message: 'Internal service authentication is not configured.'
    });
  }

  if (!receivedKey) {
    return res.status(401).json({
      success: false,
      message: 'Missing internal service key.'
    });
  }

  const expectedBuffer = Buffer.from(expectedKey);
  const receivedBuffer = Buffer.from(receivedKey);

  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return res.status(403).json({
      success: false,
      message: 'Invalid internal service key.'
    });
  }

  next();
}

export default requireInternalServiceKey;