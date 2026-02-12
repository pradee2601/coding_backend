import redis from 'redis';

const redisUrl = process.env.REDIS_URL;

const parsedUrl = (() => {
  if (!redisUrl) return null;
  try {
    return new URL(redisUrl);
  } catch {
    return null;
  }
})();

const isUpstashHost = !!parsedUrl?.hostname && parsedUrl.hostname.endsWith('upstash.io');
const isTlsUrl =
  typeof redisUrl === 'string' &&
  (redisUrl.startsWith('rediss://') ||
    // If user pasted redis:// for Upstash, still force TLS.
    (redisUrl.startsWith('redis://') && isUpstashHost));

const reconnectStrategy = (retries) => {
  if (retries > 10) {
    console.error('Max Redis reconnection attempts reached');
    return new Error('Max retries reached');
  }
  // simple linear backoff
  return retries * 200;
};

const redisClient = redisUrl
  ? redis.createClient({
      url: redisUrl,
      socket: {
        // Upstash requires TLS (rediss://) and SNI (servername)
        tls: isTlsUrl ? true : undefined,
        servername: isTlsUrl ? parsedUrl?.hostname : undefined,
        reconnectStrategy
      }
    })
  : redis.createClient({
      socket: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        reconnectStrategy
      },
      password: process.env.REDIS_PASSWORD || undefined
    });

redisClient.on('connect', () => {
  console.log(`Connected to Redis (${redisUrl ? 'REDIS_URL' : 'REDIS_HOST'})`);
});

redisClient.on('ready', () => {
  const host = parsedUrl?.hostname || process.env.REDIS_HOST || 'localhost';
  const port = parsedUrl?.port || process.env.REDIS_PORT || '6379';
  console.log(`Redis ready (host=${host}, port=${port}, tls=${isTlsUrl ? 'yes' : 'no'})`);
});

redisClient.on('end', () => {
  console.warn('Redis connection ended');
});

redisClient.on('reconnecting', () => {
  console.warn('Redis reconnecting...');
});

redisClient.on('error', (err) => {
  console.error('Redis Client Error:', err);
});

await redisClient.connect().catch(() => {
  console.warn('Redis not available, continuing without caching');
});

export default redisClient;
