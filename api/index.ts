/**
 * Vercel Serverless Function Entry Point for Cheeseholic
 */

import express from 'express';
import { apiRouter } from '../src/server/api.ts';

const app = express();

app.use(express.json());
app.use('/api', apiRouter);

export default app;
