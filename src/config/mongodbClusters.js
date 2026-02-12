/**
 * Multi-Cluster MongoDB Connection Manager
 * Shards reads across 4 free tier clusters, writes to primary
 * 
 * Clusters:
 * - MONGODB_URI (Primary): Writes + critical reads
 * - MONGODB_URI2 (Read-1): Test reads, question reads
 * - MONGODB_URI3 (Read-2): Attempt reads, submission reads  
 * - MONGODB_URI4 (Read-3): User reads, invite reads
 */

import mongoose from 'mongoose';

// Connection configurations
const connectionConfigs = [
  {
    name: 'primary',
    uri: process.env.MONGODB_URI,
    poolSize: parseInt(process.env.MONGODB_POOL_SIZE || '25'),
    minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE || '5'),
    useFor: ['write', 'all']  // All writes go here
  },
  {
    name: 'read1',
    uri: process.env.MONGODB_URI2,
    poolSize: 20,
    minPoolSize: 5,
    useFor: ['read']  // Tests, Questions
  },
  {
    name: 'read2',
    uri: process.env.MONGODB_URI3,
    poolSize: 20,
    minPoolSize: 5,
    useFor: ['read']  // Attempts, Submissions
  },
  {
    name: 'read3',
    uri: process.env.MONGODB_URI4,
    poolSize: 20,
    minPoolSize: 5,
    useFor: ['read']  // Users, Invites
  }
];

const connections = new Map();

/**
 * Get connection for operation type
 * Uses consistent hashing for read distribution
 */
export const getConnection = (operation, collectionName = null) => {
  // All writes go to primary
  if (operation === 'write') {
    return connections.get('primary');
  }

  // Route reads based on collection
  if (operation === 'read') {
    // Consistent routing by collection
    switch (collectionName) {
      case 'tests':
      case 'questions':
      case 'tags':
      case 'titles':
        return connections.get('read1');
      
      case 'testattempts':
      case 'submissions':
        return connections.get('read2');
      
      case 'users':
      case 'invites':
      case 'refreshTokens':
        return connections.get('read3');
      
      default:
        // Round-robin for unknown collections
        const readClusters = ['read1', 'read2', 'read3'];
        const random = Math.floor(Math.random() * readClusters.length);
        return connections.get(readClusters[random]);
    }
  }

  // Default to primary
  return connections.get('primary');
};

/**
 * Connect to all clusters
 */
export const connectAll = async () => {
  const connectPromises = connectionConfigs
    .filter(config => config.uri) // Only connect if URI is provided
    .map(async (config) => {
      try {
        const conn = await mongoose.createConnection(config.uri, {
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
          maxPoolSize: config.poolSize,
          minPoolSize: config.minPoolSize,
          retryWrites: true,
          w: 'majority'
        });

        connections.set(config.name, conn);
        
        conn.on('error', (err) => {
          console.error(`MongoDB ${config.name} error:`, err.message);
        });

        conn.on('disconnected', () => {
          console.warn(`MongoDB ${config.name} disconnected`);
        });

        conn.on('reconnected', () => {
          console.log(`MongoDB ${config.name} reconnected`);
        });

        console.log(`Connected to MongoDB cluster: ${config.name} (${config.useFor.join(', ')})`);
        return { name: config.name, status: 'connected' };
      } catch (error) {
        console.error(`Failed to connect to ${config.name}:`, error.message);
        return { name: config.name, status: 'failed', error: error.message };
      }
    });

  const results = await Promise.allSettled(connectPromises);
  
  // Check if primary is connected
  if (!connections.has('primary')) {
    throw new Error('Primary MongoDB connection failed - cannot start server');
  }

  return results;
};

/**
 * Disconnect all clusters
 */
export const disconnectAll = async () => {
  const disconnectPromises = [];
  for (const [name, conn] of connections.entries()) {
    disconnectPromises.push(
      conn.close().then(() => {
        console.log(`Disconnected from MongoDB: ${name}`);
      }).catch(err => {
        console.error(`Error disconnecting ${name}:`, err.message);
      })
    );
  }
  await Promise.all(disconnectPromises);
  connections.clear();
};

/**
 * Get all connection stats
 */
export const getConnectionStats = () => {
  const stats = {};
  for (const [name, conn] of connections.entries()) {
    // Safely access options - mongoose connection structure varies
    const options = conn.options || {};
    stats[name] = {
      readyState: conn.readyState,
      poolSize: options.maxPoolSize || 'N/A',
      collections: Object.keys(conn.collections || {}).length
    };
  }
  return stats;
};

/**
 * Register models on all connections
 * This ensures models work across all clusters
 */
export const registerModels = (modelDefinitions) => {
  const registeredModels = new Map();

  for (const [name, schema] of Object.entries(modelDefinitions)) {
    // Register on primary (for writes)
    const primaryConn = connections.get('primary');
    if (primaryConn) {
      registeredModels.set(`${name}:primary`, primaryConn.model(name, schema));
    }

    // Register on read replicas (for reads)
    for (const connName of ['read1', 'read2', 'read3']) {
      const conn = connections.get(connName);
      if (conn) {
        registeredModels.set(`${name}:${connName}`, conn.model(name, schema));
      }
    }
  }

  return registeredModels;
};

/**
 * Get model for specific operation
 */
export const getModel = (modelName, operation, collectionName = null) => {
  const conn = getConnection(operation, collectionName);
  if (!conn) {
    throw new Error(`No connection available for ${operation} on ${collectionName}`);
  }
  return conn.model(modelName);
};

export { connections };
