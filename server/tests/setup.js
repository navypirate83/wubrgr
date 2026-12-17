/* =====================================================================
   TEST SETUP
   Runs before every test file. It reads the .env file (for the
   database address), then sets the values the tests need: a FAKE login
   secret (so the real one is never used) and very high rate limits
   (the tests send many requests very quickly).
   ===================================================================== */

import dotenv from 'dotenv';

// Read .env first (dotenv never replaces a value that is already set)
dotenv.config({ quiet: true });

// Keep the test output tidy: the server's log writes nothing while testing (the log's own tests turn it on)
process.env.LOG_LEVEL = 'silent';

// A fake secret, only for tests
process.env.JWT_SECRET = 'test-only-secret-not-the-real-one';
process.env.RATE_LIMIT_MAX = '100000';
process.env.AUTH_RATE_LIMIT_MAX = '100000';
process.env.SIGNUP_HOURLY_MAX = '100000';
process.env.FEEDBACK_HOURLY_MAX = '100000';
process.env.OAUTH_REGISTER_HOURLY_MAX = '100000';
// Fake file-storage settings (no test ever reaches the real one: the tests catch every request)
process.env.R2_ACCOUNT_ID = 'testaccount';
process.env.R2_ACCESS_KEY_ID = 'test-key-id';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret';
process.env.R2_TRAINING_BUCKET = 'test-training';
process.env.R2_AI_BUCKET = 'test-ai';
process.env.SCRYFALL_RATE_LIMIT_MAX = '100000';
// The tests use a few fixed website addresses
process.env.CORS_ORIGINS = 'https://navypirate83.github.io,http://localhost:8081';
// Google sign-in is not set up in tests (it would call Google)
process.env.GOOGLE_CLIENT_ID = '';
