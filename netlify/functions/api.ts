import { getStore } from '@netlify/blobs';
import { handleApiRequest } from './lib/router';
import { InMemoryBlobStorage, PostgresStore, type BlobStorage } from './lib/store';

let cachedStore: PostgresStore | null = null;

function getBackendStore(): PostgresStore {
  if (!cachedStore) {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      throw new Error('DATABASE_URL environment variable is required');
    }
    cachedStore = new PostgresStore(dbUrl);
  }
  return cachedStore;
}

const fallbackBlobs = new InMemoryBlobStorage();

function getBlobStorage(): BlobStorage {
  try {
    const blobStore = getStore('masoom-assets');
    return {
      async put(key: string, data: Buffer, contentType: string): Promise<void> {
        const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
        await blobStore.set(key, ab, { metadata: { contentType } });
      },
      async get(key: string) {
        const res = await blobStore.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!res) return null;
        const meta = res.metadata as { contentType?: string } | undefined;
        return {
          data: Buffer.from(res.data),
          contentType: meta?.contentType || 'application/octet-stream'
        };
      }
    };
  } catch {
    return fallbackBlobs;
  }
}

export default async function handler(req: Request): Promise<Response> {
  const store = getBackendStore();
  const blobs = getBlobStorage();
  const adminPassword = process.env.ADMIN_PASSWORD || 'masoom-admin-change-me';
  const jwtSecret = process.env.JWT_SECRET || 'masoom-dev-jwt-secret-change-in-prod';
  return handleApiRequest(req, store, blobs, { adminPassword, jwtSecret });
}
