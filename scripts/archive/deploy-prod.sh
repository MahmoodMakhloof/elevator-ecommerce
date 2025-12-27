#!/bin/bash

# Deploy Production Environment
# This script deploys the production environment to the VPS

set -e

echo "🚀 Deploying Production Environment..."

# Confirmation prompt
read -p "⚠️  Are you sure you want to deploy to PRODUCTION? (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
    echo "❌ Deployment cancelled"
    exit 1
fi

# Load production environment variables
if [ -f .env.production ]; then
    export $(cat .env.production | grep -v '^#' | xargs)
fi

# Build and push images
echo "📦 Building Docker images..."
docker-compose --env-file .env.production build

# Deploy to VPS (if VPS_HOST is set)
if [ -n "$VPS_HOST" ]; then
    echo "📤 Deploying to VPS: $VPS_HOST"
    
    # Create backup
    echo "💾 Creating database backup..."
    ssh -i $VPS_SSH_KEY $VPS_USER@$VPS_HOST << 'ENDSSH'
        cd $VPS_DIR
        
        # Backup database
        timestamp=$(date +%Y%m%d_%H%M%S)
        docker-compose exec -T mysql mysqldump -u$MYSQL_USER -p$MYSQL_PASSWORD $MYSQL_DATABASE > backup_$timestamp.sql
        
        echo "Backup created: backup_$timestamp.sql"
ENDSSH
    
    # Copy files to VPS
    rsync -avz --exclude 'node_modules' --exclude '.git' --exclude 'dist' \
        -e "ssh -i $VPS_SSH_KEY" \
        ./ $VPS_USER@$VPS_HOST:$VPS_DIR/
    
    # Run deployment on VPS
    ssh -i $VPS_SSH_KEY $VPS_USER@$VPS_HOST << 'ENDSSH'
        cd $VPS_DIR
        
        # Load environment
        export $(cat .env.production | grep -v '^#' | xargs)
        
        # Pull latest changes
        git pull origin main || echo "Git pull failed or not a git repo"
        
        # Build and restart containers with zero-downtime
        docker-compose --env-file .env.production build
        docker-compose --env-file .env.production up -d
        
        # Run database migrations
        docker-compose exec -T backend npx prisma migrate deploy
        
        # Clean up old images
        docker image prune -f
        
        # Show status
        docker-compose ps
ENDSSH
    
    echo "✅ Production environment deployed successfully!"
else
    echo "⚠️  VPS_HOST not set. Deploying locally..."
    docker-compose --env-file .env.production down
    docker-compose --env-file .env.production up -d --build
    
    # Wait for backend to be ready
    echo "⏳ Waiting for backend to be ready..."
    sleep 10
    
    # Run database migrations
    docker-compose exec backend npx prisma migrate deploy
    
    # Show status
    docker-compose ps
    
    echo "✅ Production environment is running locally!"
fi

echo "🎉 Deployment complete!"
