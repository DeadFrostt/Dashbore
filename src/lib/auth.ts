import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { genericOAuth } from 'better-auth/plugins'
import { Database } from 'bun:sqlite'

const db = new Database(process.env.AUTH_DB_FILE ?? './auth.db', { create: true })

// initialize auth tables for the first time
 db.exec(`
  CREATE TABLE IF NOT EXISTS "user" (
    "id"            TEXT PRIMARY KEY,
    "name"          TEXT NOT NULL,
    "email"         TEXT NOT NULL UNIQUE,
    "emailVerified" INTEGER NOT NULL DEFAULT 0,
    "image"         TEXT,
    "createdAt"     TEXT NOT NULL,
    "updatedAt"     TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "session" (
    "id"          TEXT PRIMARY KEY,
    "expiresAt"   TEXT NOT NULL,
    "token"       TEXT NOT NULL UNIQUE,
    "createdAt"   TEXT NOT NULL,
    "updatedAt"   TEXT NOT NULL,
    "ipAddress"   TEXT,
    "userAgent"   TEXT,
    "userId"      TEXT NOT NULL REFERENCES "user"("id")
  );

  CREATE TABLE IF NOT EXISTS "account" (
    "id"                    TEXT PRIMARY KEY,
    "accountId"             TEXT NOT NULL,
    "providerId"            TEXT NOT NULL,
    "userId"                TEXT NOT NULL REFERENCES "user"("id"),
    "accessToken"           TEXT,
    "refreshToken"          TEXT,
    "idToken"               TEXT,
    "accessTokenExpiresAt"  TEXT,
    "refreshTokenExpiresAt" TEXT,
    "scope"                 TEXT,
    "password"              TEXT,
    "createdAt"             TEXT NOT NULL,
    "updatedAt"             TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "verification" (
    "id"         TEXT PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "value"      TEXT NOT NULL,
    "expiresAt"  TEXT NOT NULL,
    "createdAt"  TEXT,
    "updatedAt"  TEXT
  );
`)

export const auth = betterAuth({
  database: db,
  baseURL: process.env.BETTER_AUTH_URL ?? `http://localhost:${process.env.PORT ?? 3000}`,
  secret: process.env.BETTER_AUTH_SECRET,
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const allowed = process.env.ALLOWED_EMAILS?.split(',').map(e => e.trim().toLowerCase()) || []
          if (allowed.length === 0 || !allowed.includes(user.email.toLowerCase())) {
            throw new APIError('UNAUTHORIZED', { message: 'Email not authorized' })
          }
        },
      },
    },
  },
  plugins: [
    genericOAuth({
      config: [
        {
          providerId: 'oidc',
          clientId: process.env.OIDC_CLIENT_ID!,
          clientSecret: process.env.OIDC_CLIENT_SECRET!,
          discoveryUrl: process.env.OIDC_DISCOVERY_URL!,
          scopes: ['openid', 'email', 'profile'],
        },
      ],
    }),
  ],
})

export type Auth = typeof auth
