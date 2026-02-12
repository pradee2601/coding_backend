/**
 * Database Index Setup Script
 * Creates critical indexes for 1000 concurrent users
 * Run with: node src/scripts/setupIndexes.js
 */

import { connections } from '../config/mongodbClusters.js';

const INDEXES = {
  // Primary cluster indexes (writes + all reads)
  primary: [
    // Users collection
    { collection: 'users', spec: { email: 1 }, options: { unique: true } },
    { collection: 'users', spec: { googleId: 1 }, options: { sparse: true } },
    { collection: 'users', spec: { role: 1, createdAt: -1 } },
    
    // Refresh tokens
    { collection: 'refreshtokens', spec: { token: 1 }, options: { unique: true } },
    { collection: 'refreshtokens', spec: { userId: 1, expiresAt: -1 } },
    
    // Invites
    { collection: 'invites', spec: { token: 1 }, options: { unique: true } },
    { collection: 'invites', spec: { email: 1, testId: 1, used: 1 } },
    { collection: 'invites', spec: { testId: 1, used: 1, createdAt: -1 } },
  ],

  // Read cluster 1 - Tests and Questions
  read1: [
    // Tests
    { collection: 'tests', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'tests', spec: { createdBy: 1, isActive: 1, createdAt: -1 } },
    { collection: 'tests', spec: { isPublic: 1, isActive: 1 } },
    { collection: 'tests', spec: { 'questions.questionId': 1 } },
    
    // Questions
    { collection: 'questions', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'questions', spec: { tags: 1, difficulty: 1 } },
    { collection: 'questions', spec: { title: 1 } },
    { collection: 'questions', spec: { createdAt: -1 } },
    
    // Tags and Titles (if separate collections)
    { collection: 'tags', spec: { name: 1 }, options: { unique: true } },
    { collection: 'titles', spec: { name: 1 }, options: { unique: true } },
  ],

  // Read cluster 2 - Attempts and Submissions
  read2: [
    // Test Attempts - Most critical for performance
    { collection: 'testattempts', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'testattempts', spec: { userId: 1, status: 1, startedAt: -1 } },
    { collection: 'testattempts', spec: { testId: 1, status: 1 } },
    { collection: 'testattempts', spec: { userId: 1, testId: 1, status: 1 } },
    { collection: 'testattempts', spec: { testId: 1, startedAt: -1 } },
    { collection: 'testattempts', spec: { status: 1, submittedAt: -1 } },
    
    // Submissions
    { collection: 'submissions', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'submissions', spec: { attemptId: 1, questionId: 1 }, options: { unique: true } },
    { collection: 'submissions', spec: { attemptId: 1, submittedAt: -1 } },
    { collection: 'submissions', spec: { questionId: 1 } },
  ],

  // Read cluster 3 - Users and Invites (mirror of primary for reads)
  read3: [
    // Users (read-optimized)
    { collection: 'users', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'users', spec: { email: 1 } },
    { collection: 'users', spec: { role: 1 } },
    
    // Invites (read-optimized)
    { collection: 'invites', spec: { _id: 1 }, options: { unique: true } },
    { collection: 'invites', spec: { token: 1 } },
    { collection: 'invites', spec: { email: 1, used: 1 } },
  ]
};

/**
 * Create indexes on all clusters
 */
async function setupIndexes() {
  console.log('Setting up database indexes for performance...\n');

  for (const [clusterName, indexes] of Object.entries(INDEXES)) {
    const conn = connections.get(clusterName);
    if (!conn) {
      console.warn(`⚠️  Cluster ${clusterName} not connected, skipping...`);
      continue;
    }

    console.log(`📦 Creating indexes on ${clusterName}...`);

    for (const { collection, spec, options = {} } of indexes) {
      try {
        const coll = conn.collection(collection);
        const result = await coll.createIndex(spec, options);
        console.log(`  ✓ ${collection}: ${JSON.stringify(spec)} → ${result}`);
      } catch (error) {
        if (error.code === 86) {
          console.log(`  ⚠️  ${collection}: Index already exists`);
        } else {
          console.error(`  ✗ ${collection}: ${error.message}`);
        }
      }
    }
    console.log('');
  }

  console.log('✅ Index setup complete!');
}

/**
 * Drop all indexes (use with caution - for rebuilding)
 */
async function dropIndexes() {
  console.log('⚠️  Dropping all non-_id indexes...\n');

  for (const [clusterName, indexes] of Object.entries(INDEXES)) {
    const conn = connections.get(clusterName);
    if (!conn) continue;

    console.log(`📦 Dropping indexes on ${clusterName}...`);

    for (const { collection } of indexes) {
      try {
        const coll = conn.collection(collection);
        await coll.dropIndexes();
        console.log(`  ✓ ${collection}: All indexes dropped`);
      } catch (error) {
        console.error(`  ✗ ${collection}: ${error.message}`);
      }
    }
  }
}

/**
 * List current indexes
 */
async function listIndexes() {
  console.log('📋 Current indexes:\n');

  for (const [clusterName] of Object.entries(INDEXES)) {
    const conn = connections.get(clusterName);
    if (!conn) continue;

    console.log(`Cluster: ${clusterName}`);
    
    const collections = await conn.listCollections().toArray();
    for (const { name } of collections) {
      const coll = conn.collection(name);
      const indexes = await coll.indexes();
      if (indexes.length > 1) { // Skip if only _id index
        console.log(`  ${name}:`);
        indexes.forEach(idx => {
          console.log(`    - ${idx.name}: ${JSON.stringify(idx.key)}`);
        });
      }
    }
    console.log('');
  }
}

// CLI handling
const command = process.argv[2];

if (command === 'drop') {
  dropIndexes().then(() => process.exit(0));
} else if (command === 'list') {
  listIndexes().then(() => process.exit(0));
} else if (command === 'setup' || !command) {
  setupIndexes().then(() => process.exit(0));
} else {
  console.log('Usage: node setupIndexes.js [setup|list|drop]');
  process.exit(1);
}

export { setupIndexes, dropIndexes, listIndexes };
