#!/bin/bash
# EC2 Instance Setup Script
# Run on each EC2 instance after creation

set -e

echo "🚀 Starting EC2 setup for 1000-user deployment..."

# Update system
sudo yum update -y

# Install Node.js 18
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo yum install -y nodejs

# Install PM2 globally
sudo npm install -g pm2

# Install Nginx
sudo yum install -y nginx

# Create app directory
sudo mkdir -p /var/www/backend
sudo chown ec2-user:ec2-user /var/www/backend

# Install Git
sudo yum install -y git

echo "✅ Base packages installed"

# Setup Nginx
echo "🔧 Configuring Nginx..."
sudo tee /etc/nginx/nginx.conf > /dev/null <<'EOF'
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log;
pid /run/nginx.pid;

events {
    worker_connections 1024;
    use epoll;
    multi_accept on;
}

http {
    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for" '
                    'rt=$request_time uct="$upstream_connect_time" '
                    'uht="$upstream_header_time" urt="$upstream_response_time"';

    access_log /var/log/nginx/access.log main;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;
    client_max_body_size 50M;

    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml application/json application/javascript application/rss+xml application/atom+xml image/svg+xml;

    # Rate limiting zone (1MB = ~16k IPs)
    limit_req_zone $binary_remote_addr zone=api:10m rate=100r/m;

    # Upstream backend servers
    upstream backend {
        least_conn;
        server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;
        # Add other instances here if load balancing
        # server 10.0.2.10:3001 max_fails=3 fail_timeout=30s;
        # server 10.0.3.10:3001 max_fails=3 fail_timeout=30s;
        keepalive 32;
    }

    server {
        listen 80;
        server_name _;

        # Health check endpoint (bypass rate limiting)
        location /health {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_connect_timeout 5s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;
        }

        # API endpoints with rate limiting
        location /api/ {
            limit_req zone=api burst=20 nodelay;
            
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_connect_timeout 5s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;
            
            # Cache static API responses (tests, questions)
            location ~ ^/api/(tests|questions|tags|titles) {
                proxy_pass http://backend;
                proxy_cache_valid 200 5m;
                expires 5m;
                add_header Cache-Control "public, no-transform";
            }
        }

        # Default location
        location / {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
}
EOF

# Test Nginx config
sudo nginx -t

# Start Nginx
sudo systemctl enable nginx
sudo systemctl start nginx

echo "✅ Nginx configured and started"

# Create PM2 ecosystem file
cat > /var/www/backend/ecosystem.config.js <<'EOF'
module.exports = {
  apps: [{
    name: 'coding-assessment-api',
    script: './src/index.js',
    instances: 'max',  // Use all CPU cores
    exec_mode: 'cluster',
    max_memory_restart: '512M',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    listen_timeout: 10000,
    kill_timeout: 5000,
    watch: false,
    max_restarts: 10,
    min_uptime: '10s',
    restart_delay: 4000,
    combine_logs: true
  }]
};
EOF

echo "✅ PM2 ecosystem file created"

# Setup log directory
mkdir -p /var/www/backend/logs

echo ""
echo "📋 Next steps:"
echo "1. Upload your backend code to /var/www/backend"
echo "2. Create .env file with your 4 MongoDB URIs"
echo "3. Run: cd /var/www/backend && npm install"
echo "4. Run: pm2 start ecosystem.config.js"
echo "5. Run: pm2 save && pm2 startup"
echo ""
echo "✅ EC2 setup complete!"
