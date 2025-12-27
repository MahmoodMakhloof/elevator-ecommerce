#!/bin/bash

# Deploy Test Environment
# This script deploys the test environment to the VPS

set -e

echo "🚀 Deploying Test Environment..."

# Load test environment variables
if [ -f .env.test ]; then
    export $(cat .env.test | grep -v '^#' | xargs)
fi

# Build and push images
echo "📦 Building Docker images..."
docker-compose --env-file .env.test build

# Deploy to VPS (if VPS_HOST is set)
if [ -n "$VPS_HOST" ]; then
    echo "📤 Deploying to VPS: $VPS_HOST"
    
    # Copy files to VPS
    rsync -avz --exclude 'node_modules' --exclude '.git' --exclude 'dist' \
        -e "ssh -i $VPS_SSH_KEY" \
        ./ $VPS_USER@$VPS_HOST:$VPS_DIR/
    
    # Run deployment on VPS
    ssh -i $VPS_SSH_KEY $VPS_USER@$VPS_HOST << 'ENDSSH'
        cd $VPS_DIR
        
        # Load environment
        export $(cat .env.test | grep -v '^#' | xargs)
        
        # Pull latest changes
        git pull origin develop || echo "Git pull failed or not a git repo"
        
        # Build and restart containers
        docker-compose --env-file .env.test down
        docker-compose --env-file .env.test up -d --build
        
        # Run database migrations
        docker-compose exec -T backend npx prisma migrate deploy
        
        # Show status
        docker-compose ps
ENDSSH
    
    echo "✅ Test environment deployed successfully!"
else
    echo "🏠 Running locally..."
    docker-compose --env-file .env.test down
    docker-compose --env-file .env.test up -d --build
    
    # Wait for backend to be ready
    echo "⏳ Waiting for backend to be ready..."
    sleep 10
    
    # Run database migrations
    docker-compose exec backend npx prisma migrate deploy
    
    # Show status
    docker-compose ps
    
    echo "✅ Test environment is running locally!"
fi

echo "🎉 Deployment complete!"
