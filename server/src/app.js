const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const campusRoutes = require('./routes/campusRoutes');
const verificationRoutes = require('./routes/verificationRoutes');
const supabaseAuth = require('./middleware/supabaseAuth');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const trustedProxyAddresses = (process.env.TRUSTED_PROXY_ADDRESSES || '')
  .split(',')
  .map((address) => address.trim())
  .filter(Boolean);
const configuredOrigins = process.env.CLIENT_ORIGINS
  || (isProduction ? '' : 'http://localhost:5173');
const allowedOrigins = new Set(
  configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
);

if (isProduction && allowedOrigins.size === 0) {
  throw new Error('CLIENT_ORIGINS must contain the deployed frontend origin in production');
}

if (trustedProxyAddresses.length) {
  app.set('trust proxy', trustedProxyAddresses);
}

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, false);
    return callback(null, allowedOrigins.has(origin));
  },
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
}));
app.use(express.json({ limit: '32kb' }));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
}));

app.use('/api', supabaseAuth);
app.use('/api/verification', verificationRoutes);
app.use('/api', campusRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'Amrit Science Campus API is running' });
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

app.use((err, req, res, next) => {
  if (err.name === 'MulterError' && err.aggregateLimit) {
    return res.status(413).json({ success: false, message: 'Total post media must be 25 MB or smaller' });
  }
  if (err.name === 'MulterError' && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'Video uploads must be 25 MB or smaller; images must be 5 MB or smaller' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: 'Submit one supported image or video file' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ success: false, message: 'Request body must be valid JSON' });
  }

  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
});

module.exports = app;
