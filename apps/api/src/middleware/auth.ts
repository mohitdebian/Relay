import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { pool } from '../db';
import jwt from 'jsonwebtoken';

const NEON_AUTH_URL =
  process.env.NEON_AUTH_BASE_URL ||
  'https://ep-falling-cell-axrlzm3b.neonauth.c-4.us-east-2.aws.neon.tech/neondb/auth';

const ALLOWED_JWT_ALGS = new Set(['EdDSA', 'RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512']);
const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedJwk {
  keyObject: crypto.KeyObject;
  alg?: string;
}

let jwksCache: { keys: Map<string, CachedJwk>; expiresAt: number } | null = null;

async function fetchJwks(): Promise<Map<string, CachedJwk>> {
  const response = await fetch(`${NEON_AUTH_URL}/.well-known/jwks.json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`JWKS fetch failed with status ${response.status}`);
  }
  const body = (await response.json()) as {
    keys?: Array<crypto.JsonWebKey & { kid?: string; alg?: string }>;
  };
  const keyMap = new Map<string, CachedJwk>();
  for (const jwk of body.keys || []) {
    if (jwk.kid) {
      keyMap.set(jwk.kid, {
        keyObject: crypto.createPublicKey({ key: jwk, format: 'jwk' }),
        alg: jwk.alg,
      });
    }
  }
  jwksCache = { keys: keyMap, expiresAt: Date.now() + JWKS_CACHE_TTL_MS };
  return keyMap;
}

async function getSigningKey(kid: string): Promise<CachedJwk | undefined> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) {
    const cached = jwksCache.keys.get(kid);
    if (cached) return cached;
  }
  const keys = await fetchJwks();
  return keys.get(kid);
}

interface DecodedJwtPayload {
  id?: string;
  sub?: string;
  email?: string;
  name?: string;
  exp?: number;
  nbf?: number;
}

async function verifyNeonJwt(token: string): Promise<DecodedJwtPayload> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    kid?: string;
    alg?: string;
  };

  if (!header.kid || !header.alg || !ALLOWED_JWT_ALGS.has(header.alg)) {
    throw new Error('Unsupported or missing JWT header fields');
  }

  const keyEntry = await getSigningKey(header.kid);
  if (!keyEntry) {
    throw new Error('Unknown signing key');
  }
  if (keyEntry.alg && keyEntry.alg !== header.alg) {
    throw new Error('JWT algorithm mismatch');
  }

  if (header.alg === 'EdDSA') {
    const valid = crypto.verify(
      null,
      Buffer.from(`${headerB64}.${payloadB64}`),
      keyEntry.keyObject,
      Buffer.from(sigB64, 'base64url')
    );
    if (!valid) {
      throw new Error('Invalid EdDSA signature');
    }
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as DecodedJwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && now >= payload.exp) {
      throw new Error('Token expired');
    }
    if (typeof payload.nbf === 'number' && now < payload.nbf) {
      throw new Error('Token not active yet');
    }
    return payload;
  }

  return jwt.verify(token, keyEntry.keyObject, {
    algorithms: ['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512'],
  }) as DecodedJwtPayload;
}

export interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
  };
  workspaceId?: number;
}

// Simple in-memory cache to prevent slow API calls on every request
const sessionCache = new Map<string, { user: any; expiresAt: number }>();

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: No token provided' });
    return;
  }

  const token = authHeader.split(' ')[1];

  const workspaceIdHeader = req.headers['x-workspace-id'];
  if (workspaceIdHeader && !Array.isArray(workspaceIdHeader)) {
    const parsedId = parseInt(workspaceIdHeader, 10);
    if (!isNaN(parsedId)) {
      req.workspaceId = parsedId;
    }
  }

  const handleAuthenticatedUser = async (email: string, subId: string, _name: string) => {
    try {
      let result = await pool.query('SELECT id, email FROM users WHERE email = $1', [email]);
      let user = result.rows[0];

      if (!user) {
        const insertResult = await pool.query(
          `INSERT INTO users (email, password_hash)
           VALUES ($1, $2)
           ON CONFLICT (email) DO NOTHING
           RETURNING id, email`,
          [email, subId]
        );
        if (insertResult.rows.length > 0) {
          user = insertResult.rows[0];
        } else {
          result = await pool.query('SELECT id, email FROM users WHERE email = $1', [email]);
          user = result.rows[0];
        }
      }

      if (!user) {
        res.status(500).json({ error: 'Internal server error' });
        return;
      }

      req.user = { id: user.id, email: user.email };
      next();
    } catch (dbError) {
      console.error('JIT user creation error:', dbError);
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  if (token.split('.').length === 3) {
    try {
      const payload = await verifyNeonJwt(token);
      const email = payload.email;
      const subId = payload.sub || payload.id;

      if (!email || !subId) {
        res.status(401).json({ error: 'Unauthorized: Token missing email or sub' });
        return;
      }

      await handleAuthenticatedUser(email, subId, payload.name || email.split('@')[0]);
    } catch {
      res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  } else {
    // Check cache first
    const cached = sessionCache.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      await handleAuthenticatedUser(
        cached.user.email,
        cached.user.id,
        cached.user.name || cached.user.email.split('@')[0]
      );
      return;
    }

    if (token.startsWith('relay_ws_')) {
      try {
        const keyHash = crypto.createHash('sha256').update(token).digest('hex');

        const dbClient = await pool.connect();
        try {
          const result = await dbClient.query(
            'SELECT id, workspace_id, name FROM workspace_api_keys WHERE key_hash = $1 AND revoked_at IS NULL',
            [keyHash]
          );

          if (result.rows.length === 0) {
            res.status(401).json({ error: 'Unauthorized: Invalid or revoked workspace API key' });
            return;
          }

          const keyInfo = result.rows[0];

          // Impersonate a workspace admin/owner so existing route logic works seamlessly
          const ownerResult = await dbClient.query(
            "SELECT user_id FROM workspace_members WHERE workspace_id = $1 AND LOWER(role) IN ('owner', 'admin') LIMIT 1",
            [keyInfo.workspace_id]
          );

          if (ownerResult.rows.length === 0) {
            res.status(401).json({ error: 'Unauthorized: Workspace has no valid owner or admin' });
            return;
          }

          // Update last used asynchronously
          dbClient
            .query('UPDATE workspace_api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = $1', [
              keyInfo.id,
            ])
            .catch((e) => console.error('Failed to update last_used_at for workspace key:', e));

          req.user = {
            id: ownerResult.rows[0].user_id,
            email: `workspace_key_${keyInfo.id}@relay.internal`,
          };
          req.workspaceId = keyInfo.workspace_id;
          (req as any).isWorkspaceKey = true;

          next();
          return;
        } finally {
          dbClient.release();
        }
      } catch (error) {
        console.error('Workspace API key verification error:', error);
        res.status(500).json({ error: 'Internal server error during authentication' });
        return;
      }
    }

    try {
      const response = await fetch(`${NEON_AUTH_URL}/get-session`, {
        headers: {
          Cookie: `__Secure-neon-auth.session_token=${token}; neon-auth.session_token=${token}; better-auth.session_token=${token}`,
        },
      });

      const data = await response.json();

      if (!data || !data.session || !data.user || !data.user.email) {
        res.status(401).json({ error: 'Unauthorized: Invalid session' });
        return;
      }

      sessionCache.set(token, { user: data.user, expiresAt: Date.now() + 60000 });
      await handleAuthenticatedUser(
        data.user.email,
        data.user.id,
        data.user.name || data.user.email.split('@')[0]
      );
    } catch (error) {
      console.error('Auth verification error:', error);
      res.status(500).json({ error: 'Internal server error during authentication' });
    }
  }
}

export async function checkWorkspaceRole(
  userId: number,
  workspaceId: number,
  requiredRoles: string[] = ['admin', 'owner', 'viewer']
): Promise<boolean> {
  try {
    const result = await pool.query(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [workspaceId, userId]
    );
    if (result.rows.length === 0) return false;
    const role = result.rows[0].role;
    return requiredRoles.map((r) => r.toLowerCase()).includes(role.toLowerCase());
  } catch (error) {
    console.error('Error checking role:', error);
    return false;
  }
}
