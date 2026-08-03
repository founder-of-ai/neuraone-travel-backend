require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');

const flightsRouter = require('./routes/flights');
const trainsRouter = require('./routes/trains');
const planRouter = require('./routes/plan');

const app = express();

// Middleware: Enable response compression & JSON parsing
app.use(compression());
app.use(cors());
app.use(express.json());

// Health & Status endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'NeuraOne Travel API',
    uptime: process.uptime(),
    keysConfigured: {
      openai: Boolean(process.env.OPENAI_API_KEY),
      aviationstack: Boolean(process.env.AVIATIONSTACK_API_KEY),
      railradar: Boolean(process.env.RAILRADAR_API_KEY),
    },
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'NeuraOne Travel API' });
});

// Routes
app.use('/api/flights', flightsRouter);
app.use('/api/trains', trainsRouter);
app.use('/api/plan', planRouter);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err.stack || err.message);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 NeuraOne Travel backend running on port ${PORT}`);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});
