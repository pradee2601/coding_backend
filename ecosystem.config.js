module.exports = {
  apps: [
    {
      name: 'codeassess-backend',
      script: 'src/index.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'development',
        PORT: 3001
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3001
      },
      // Configuration for 1000+ concurrent users
      max_memory_restart: '512M',
      node_args: '--max-old-space-size=512',
      
      // Auto-restart configuration
      watch: false,
      ignore_watch: ['node_modules', 'logs', '.git'],
      
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      
      // Process management
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
      
      // Health check
      health_check_grace_period: 3000,
      health_check_fatal_exceptions: true,
      
      // Environment variables (will be overridden by .env file)
      env_file: '.env',
      
      // Performance tuning
      increment_var: 'PORT',
      min_uptime: '10s',
      max_restarts: 10,
      
      // Cluster mode for multi-core utilization
      instance_var: 'INSTANCE_ID',
      
      // Graceful shutdown
      shutdown_with_message: true,
      
      // Custom monitoring
      pmx: true,
      
      // Auto-restart on file changes (development only)
      development: {
        watch: true,
        ignore_watch: ['node_modules', 'logs', '.git', 'tests']
      }
    }
  ],
  
  deploy: {
    production: {
      user: 'ec2-user',
      host: ['your-ec2-instance.com'],
      ref: 'origin/main',
      repo: 'https://github.com/your-repo/codeassess.git',
      path: '/home/ec2-user/codeassess',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': '',
      'ssh_options': 'StrictHostKeyChecking=no'
    },
    staging: {
      user: 'ec2-user',
      host: ['staging.your-ec2-instance.com'],
      ref: 'origin/develop',
      repo: 'https://github.com/your-repo/codeassess.git',
      path: '/home/ec2-user/codeassess',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env staging'
    }
  }
};
