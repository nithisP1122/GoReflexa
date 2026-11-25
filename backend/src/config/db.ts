import dotenv from 'dotenv';
dotenv.config();

import dns from 'dns';
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // fallback to system dns
}

import mongoose from 'mongoose';

/**
 * Masks sensitive credentials from MongoDB URI for safe logging.
 * Replaces the password portion with asterisks to prevent credentials exposure.
 */
export const maskMongoUri = (rawUri: string): string => {
  if (!rawUri) return '<empty-uri>';
  try {
    return rawUri.replace(/\/\/([^:]+):(.*)@([^@/]+)/, '//$1:******@$3');
  } catch {
    return 'mongodb://***:***@...';
  }
};

/**
 * Normalizes MongoDB connection URI:
 * 1. Strips any duplicated 'MONGODB_URI=' prefix.
 * 2. Ensures the URI is trimmed.
 */
export const getCleanMongoUri = (): string => {
  let uri = (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/goreflexa').trim();
  while (uri.startsWith('MONGODB_URI=')) {
    uri = uri.replace(/^MONGODB_URI=/, '').trim();
  }
  if ((uri.startsWith('"') && uri.endsWith('"')) || (uri.startsWith("'") && uri.endsWith("'"))) {
    uri = uri.slice(1, -1).trim();
  }

  // Only fix unencoded '@' in password if multiple '@' characters exist in the URI
  const atCount = (uri.match(/@/g) || []).length;
  if (atCount > 1) {
    const protoEnd = uri.indexOf('://');
    if (protoEnd !== -1) {
      const proto = uri.slice(0, protoEnd + 3);
      const afterProto = uri.slice(protoEnd + 3);
      const lastAt = afterProto.lastIndexOf('@');
      const userinfo = afterProto.slice(0, lastAt);
      const hostAndRest = afterProto.slice(lastAt + 1);
      const colonIndex = userinfo.indexOf(':');
      if (colonIndex !== -1) {
        const username = userinfo.slice(0, colonIndex);
        const rawPassword = userinfo.slice(colonIndex + 1);
        const fixedPassword = rawPassword.replace(/@/g, '%40');
        uri = `${proto}${username}:${fixedPassword}@${hostAndRest}`;
      }
    }
  }

  // Ensure target database is goreflexa if omitted in the URI path
  if (uri.includes('.mongodb.net/') && !uri.match(/\.mongodb\.net\/[a-zA-Z0-9_-]+/)) {
    uri = uri.replace('.mongodb.net/', '.mongodb.net/goreflexa');
  } else if (uri.endsWith('.mongodb.net')) {
    uri = `${uri}/goreflexa?retryWrites=true&w=majority`;
  }

  return uri;
};

let cachedPromise: Promise<typeof mongoose> | null = null;

export const connectDB = async (): Promise<void> => {
  // If already connected, reuse connection (critical for Vercel serverless)
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (cachedPromise) {
    await cachedPromise;
    return;
  }

  const uri = getCleanMongoUri();
  const maskedUri = maskMongoUri(uri);

  try {
    cachedPromise = mongoose.connect(uri, {
      dbName: 'goreflexa',
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
      retryWrites: true,
    });
    await cachedPromise;
    console.log(
      `[Database] MongoDB connected successfully to database "${mongoose.connection.name}" (${maskedUri})`
    );
  } catch (error: any) {
    cachedPromise = null;
    let detail = error.message;
    if (error.reason && error.reason.servers) {
      const shardErrors: string[] = [];
      for (const [address, desc] of error.reason.servers.entries()) {
        if (desc.error) {
          shardErrors.push(`${address}: ${desc.error.message || desc.error}`);
        }
      }
      if (shardErrors.length > 0) {
        detail += ` [Shard Details: ${shardErrors.join('; ')}]`;
      }
    }
    console.error(`[Database] Error: Could not connect to MongoDB (${maskedUri}): ${detail}`);

    if (error.message.includes('ENOTFOUND') || error.message.includes('querySrv')) {
      console.warn(
        `[Database] Note: The MongoDB cluster hostname could not be resolved via DNS. Please check that your cluster domain is correct and your internet connection is active.`
      );
    } else if (error.message.includes('Authentication failed') || error.message.includes('bad auth')) {
      console.warn(
        `[Database] Note: Authentication failed. Please verify your database username and password in backend/.env.`
      );
    } else if (error.message.includes('ECONNREFUSED')) {
      console.warn(
        `[Database] Note: Connection refused. Ensure your MongoDB server is running or provide a valid MongoDB Atlas connection string in backend/.env.`
      );
    }
    throw new Error(detail);
  }

  mongoose.connection.on('error', (err) => {
    console.error('[Database] MongoDB connection error:', err.message);
  });
};
