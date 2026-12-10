import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  analyzeImageWithGemini,
  evaluateClaimantAnswersWithGemini,
  generateOwnershipQuestionsWithGemini,
  isGeminiConfigured,
} from './server/geminiService.ts';
import { runSevenAgentInvestigation } from './server/agentsOrchestrator.ts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  scoreLostFoundPair,
} from './src/lib/matchingEngine.ts';
import type { FoundItem, LostItem } from './src/types/trace.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Load Firebase projectId safely for stateless ID token verification (requires zero IAM)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  firebaseProjectId = '';
}

if (firebaseProjectId && getApps().length === 0) {
  initializeApp({ projectId: firebaseProjectId });
}

interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
}

// Optional auth middleware for public demo / signed-in mode: verifies Bearer token when supplied,
// and rejects malformed/spoofed tokens strictly.
async function verifyOptionalAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next();
    return;
  }
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Invalid Authorization header format.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  if (!firebaseProjectId || getApps().length === 0) {
    res.status(503).json({ error: 'Firebase token verification is not initialized.' });
    return;
  }
  try {
    const decoded = await getAuth(getApp()).verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Health-check endpoint (Cloud Run readiness / liveness)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'trace-ai',
      geminiConfigured: isGeminiConfigured(),
      firebaseConfigured: Boolean(firebaseProjectId),
      timestamp: new Date().toISOString(),
    });
  });

  // Analyze uploaded image with Vision Agent (Gemini 4 Hydrogen or explicit Demo Mode)
  app.post(
    '/api/vision/analyze',
    verifyOptionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body as {
          imageBase64?: unknown;
          mimeType?: unknown;
          contextHint?: unknown;
          forceDemo?: unknown;
        };

        const forceDemo = body.forceDemo === true;
        const mimeType = typeof body.mimeType === 'string' ? body.mimeType : undefined;
        const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined;
        const contextHint = typeof body.contextHint === 'string' ? body.contextHint.slice(0, 300) : '';

        if (imageBase64 && mimeType) {
          if (
            !ALLOWED_IMAGE_MIME_TYPES.includes(
              mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
            )
          ) {
            res.status(400).json({ error: 'Unsupported image MIME type. Use JPEG, PNG, or WebP.' });
            return;
          }
          const approxBytes = Math.ceil((imageBase64.length * 3) / 4);
          if (approxBytes > MAX_IMAGE_SIZE_BYTES + 1024) {
            res.status(413).json({ error: 'Image exceeds 5MB maximum size limit.' });
            return;
          }
        }

        const result = await analyzeImageWithGemini({
          imageBase64,
          mimeType,
          contextHint,
          forceDemo,
        });
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Vision analysis failed.';
        res.status(502).json({ error: msg });
      }
    }
  );

  // Score a single lost/found pair transparently
  app.post('/api/matches/score', verifyOptionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as { lostItem?: LostItem; foundItem?: FoundItem };
    if (!body?.lostItem || !body?.foundItem) {
      res.status(400).json({ error: 'Both lostItem and foundItem payloads are required.' });
      return;
    }
    const breakdown = scoreLostFoundPair(body.lostItem, body.foundItem);
    res.json(breakdown);
  });

  // Execute full 7-Agent Investigation Orchestration
  app.post(
    '/api/investigate',
    verifyOptionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body as {
          lostItem?: LostItem;
          foundItems?: FoundItem[];
          forceDemo?: boolean;
        };
        if (!body?.lostItem || !Array.isArray(body.foundItems)) {
          res.status(400).json({ error: 'lostItem and foundItems array are required.' });
          return;
        }
        const ownerId = req.user?.uid || body.lostItem.ownerId || 'demo-student';
        const session = await runSevenAgentInvestigation({
          lostItem: body.lostItem,
          foundItems: body.foundItems.slice(0, 25),
          ownerId,
          forceDemo: body.forceDemo === true,
        });
        res.json(session);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Investigation orchestration failed.';
        res.status(502).json({ error: msg });
      }
    }
  );

  // Verification Agent: Generate private ownership questions (never expose answers)
  app.post(
    '/api/verify/questions',
    verifyOptionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body as {
          lostItem?: LostItem;
          foundItem?: FoundItem;
          privateClues?: string;
          forceDemo?: boolean;
        };
        if (!body?.lostItem || !body?.foundItem) {
          res.status(400).json({ error: 'lostItem and foundItem are required.' });
          return;
        }
        const result = await generateOwnershipQuestionsWithGemini({
          lostItem: body.lostItem,
          foundItem: body.foundItem,
          privateClues: typeof body.privateClues === 'string' ? body.privateClues.slice(0, 800) : '',
          forceDemo: body.forceDemo === true,
        });
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to generate verification questions.';
        res.status(502).json({ error: msg });
      }
    }
  );

  // Verification Agent: Evaluate claimant answers
  app.post(
    '/api/verify/evaluate',
    verifyOptionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body as {
          questions?: string[];
          answers?: string[];
          privateClues?: string;
          lostItem?: LostItem;
          forceDemo?: boolean;
        };
        if (
          !Array.isArray(body?.questions) ||
          !Array.isArray(body?.answers) ||
          !body?.lostItem
        ) {
          res.status(400).json({ error: 'questions, answers, and lostItem are required.' });
          return;
        }
        const result = await evaluateClaimantAnswersWithGemini({
          questions: body.questions.slice(0, 5),
          answers: body.answers.slice(0, 5).map((a) => String(a).slice(0, 600)),
          privateClues: typeof body.privateClues === 'string' ? body.privateClues.slice(0, 800) : '',
          lostItem: body.lostItem,
          forceDemo: body.forceDemo === true,
        });
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verification evaluation failed.';
        res.status(502).json({ error: msg });
      }
    }
  );

  return app;
}

async function startServer() {
  const app = createApp();

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TRACE AI server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start server only when executed directly (allows Vitest supertest/import tests without binding port)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start TRACE AI server:', err);
    process.exit(1);
  });
}
