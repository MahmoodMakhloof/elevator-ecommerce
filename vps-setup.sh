#!/bin/bash

# VPS Setup Script
# This script sets up a fresh VPS for the Elevator E-commerce application

set -e

echo "🔧 Setting up VPS for Elevator E-commerce..."

# Update system
echo "📦 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Install essential tools
echo "🛠️ Installing essential tools..."
sudo apt install -y curl git wget software-properties-common

# Install Docker
echo "🐳 Installing Docker..."
if ! command -v docker &> /dev/null; then
    curl -fsSL https://get.docker.com -o get-docker.sh
    sudo sh get-docker.sh
    sudo usermod -aG docker $USER
    rm get-docker.sh
    echo "Docker installed successfully"
else
    echo "Docker already installed"
fi

# Install Docker Compose
echo "🐳 Installing Docker Compose..."
if ! command -v docker-compose &> /dev/null; then
    sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    sudo chmod +x /usr/local/bin/docker-compose
    echo "Docker Compose installed successfully"
else
    echo "Docker Compose already installed"
fi

# Create application directory
echo "📁 Creating application directory..."
sudo mkdir -p /var/www/elevator-ecommerce
sudo chown -R $USER:$USER /var/www/elevator-ecommerce

# Setup firewall
echo "🔥 Configuring firewall..."
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

# Install Certbot for SSL
echo "🔒 Installing Certbot..."
sudo apt install -y certbot

# Create SSL directory
sudo mkdir -p /var/www/elevator-ecommerce/nginx/ssl

# Generate SSL certificates
echo "🔐 Generating SSL certificates..."
echo "⚠️  Make sure your DNS records are pointing to this server!"
read -p "Enter your email for Let's Encrypt: " email
read -p "Enter your domain (e.g., elevatex.io): " domain

# Generate certificates for all subdomains
sudo certbot certonly --standalone --preferred-challenges http \
    --email $email \
    --agree-tos \
    --no-eff-email \
    -d $domain \
    -d www.$domain \
    -d api.$domain \
    -d trader.$domain \
    -d admin.$domain

# Setup certificate renewal
echo "🔄 Setting up certificate auto-renewal..."
sudo systemctl enable certbot.timer
sudo systemctl start certbot.timer

# Clone repository (if needed)
echo "📥 Ready to clone repository..."
echo "Run: cd /var/www/elevator-ecommerce && git clone <your-repo-url> ."

# Display next steps
echo ""
echo "✅ VPS setup complete!"
echo ""
echo "📋 Next steps:"
echo "1. Clone your repository to /var/www/elevator-ecommerce"
echo "2. Copy and configure .env.production file"
echo "3. Update nginx/conf.d/elevator.conf with your domain"
echo "4. Run: cd /var/www/elevator-ecommerce && docker-compose up -d"
echo "5. Run migrations: docker-compose exec backend npx prisma migrate deploy"
echo ""
echo "🎉 Your VPS is ready for deployment!"
