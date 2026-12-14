/**
 * Vercel Serverless Function Entry Point for Cheeseholic
 */

import express from 'express';
import { apiRouter } from '../src/server/api.ts';

const app = express();

app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/api', apiRouter);

export default app;
