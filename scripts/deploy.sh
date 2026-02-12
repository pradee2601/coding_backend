#!/bin/bash
# Quick deployment script
# Usage: ./deploy.sh [environment]

ENV=${1:-production}
APP_DIR="/var/www/backend"

echo "🚀 Deploying to $ENV environment..."

# Navigate to app directory
cd $APP_DIR

# Pull latest code (if using git)
# git pull origin main

# Install dependencies
echo "📦 Installing dependencies..."
npm ci --production

# Setup indexes (run once per cluster)
if [ "$SETUP_INDEXES" = "true" ]; then
  echo "🔧 Setting up database indexes..."
  node src/scripts/setupIndexes.js
fi

# Pre-warm cache (optional)
if [ "$PREWARM_CACHE" = "true" ]; then
  echo "🔥 Pre-warming cache..."
  node src/scripts/prewarmCache.js
fi

# Restart PM2
echo "🔄 Restarting application..."
pm2 restart ecosystem.config.js --env $ENV || pm2 start ecosystem.config.js --env $ENV

# Save PM2 config
pm2 save

# Show status
pm2 status

echo "✅ Deployment complete!"
echo ""
echo "📊 Monitor with: pm2 monit"
echo "📝 View logs with: pm2 logs"
echo ""
