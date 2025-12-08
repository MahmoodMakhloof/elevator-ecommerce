#!/bin/bash

# ===========================================
# VPS Initial Setup Script
# For fresh Ubuntu/Debian VPS
# ===========================================

set -e

echo "🚀 Starting VPS initial setup for Elevator E-commerce..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# ============================================
# Configuration Variables (CHANGE THESE!)
# ============================================
DEPLOY_USER="elevator"
DEPLOY_PASSWORD="fdsajkl;"  # ⚠️ CHANGE THIS!
PROJECT_DIR="/var/www/elevator-ecommerce"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
   echo -e "${RED}Please run as root: sudo bash vps-initial-setup.sh${NC}"
   exit 1
fi

echo -e "${YELLOW}⚠️  WARNING: This will create user '$DEPLOY_USER' with the configured password${NC}"
read -p "Continue? (yes/no): " confirm
[[ "$confirm" != "yes" ]] && exit 0

# ============================================
# 1. Update system
# ============================================
echo -e "${GREEN}📦 Updating system packages...${NC}"
apt update && apt upgrade -y

# ============================================
# 2. Install essential tools
# ============================================
echo -e "${GREEN}🛠️ Installing essential tools...${NC}"
apt install -y \
    curl \
    wget \
    git \
    vim \
    htop \
    ufw \
    fail2ban \
    software-properties-common \
    apt-transport-https \
    ca-certificates \
    gnupg \
    lsb-release

# ============================================
# 3. Create deployment user
# ============================================
echo -e "${GREEN}📝 Creating deployment user: $DEPLOY_USER${NC}"
if id "$DEPLOY_USER" &>/dev/null; then
    echo -e "${YELLOW}User $DEPLOY_USER already exists${NC}"
else
    # Create user with home directory
    useradd -m -s /bin/bash "$DEPLOY_USER"
    
    # Set password (non-interactive)
    echo "$DEPLOY_USER:$DEPLOY_PASSWORD" | chpasswd
    
    # Add to sudo group
    usermod -aG sudo "$DEPLOY_USER"
    
    echo -e "${GREEN}✅ User $DEPLOY_USER created with sudo access${NC}"
fi

# ============================================
# 4. Setup SSH keys
# ============================================
echo -e "${GREEN}🔑 Setting up SSH keys...${NC}"
DEPLOY_HOME="/home/$DEPLOY_USER"
mkdir -p "$DEPLOY_HOME/.ssh"
chmod 700 "$DEPLOY_HOME/.ssh"

# Copy root's authorized_keys if exists
if [ -f /root/.ssh/authorized_keys ]; then
    cp /root/.ssh/authorized_keys "$DEPLOY_HOME/.ssh/authorized_keys"
    chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"
    chown -R "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
    echo -e "${GREEN}✅ SSH keys copied from root${NC}"
else
    touch "$DEPLOY_HOME/.ssh/authorized_keys"
    chmod 600 "$DEPLOY_HOME/.ssh/authorized_keys"
    chown -R "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
    echo -e "${YELLOW}⚠️  No SSH keys found. Add your public key manually:${NC}"
    echo "   echo 'your-ssh-public-key' >> $DEPLOY_HOME/.ssh/authorized_keys"
fi

# ============================================
# 5. Install Docker
# ============================================
echo -e "${GREEN}🐳 Installing Docker...${NC}"
if ! command -v docker &> /dev/null; then
    # Add Docker's official GPG key
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    
    # Add repository
    echo \
      "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
      $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
      tee /etc/apt/sources.list.d/docker.list > /dev/null
    
    apt update
    apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    
    # Add deploy user to docker group
    usermod -aG docker "$DEPLOY_USER"
    
    echo -e "${GREEN}✅ Docker installed${NC}"
else
    echo -e "${YELLOW}Docker already installed${NC}"
    usermod -aG docker "$DEPLOY_USER"
fi

# ============================================
# 6. Configure Firewall (UFW)
# ============================================
echo -e "${GREEN}🔥 Configuring firewall...${NC}"
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable
echo -e "${GREEN}✅ Firewall configured (ports 22, 80, 443 open)${NC}"

# ============================================
# 7. Configure Fail2Ban
# ============================================
echo -e "${GREEN}🛡️ Configuring Fail2Ban...${NC}"
systemctl enable fail2ban
systemctl start fail2ban
echo -e "${GREEN}✅ Fail2Ban enabled${NC}"

# ============================================
# 8. Secure SSH
# ============================================
echo -e "${GREEN}🔒 Securing SSH...${NC}"
cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak

# Disable root login (after confirming SSH key works)
read -p "Disable root login? (recommended after testing SSH key) (yes/no): " disable_root
if [[ "$disable_root" == "yes" ]]; then
    sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
    echo -e "${GREEN}✅ Root login disabled${NC}"
fi

# Disable password authentication (use keys only)
read -p "Disable password authentication? (recommended for production) (yes/no): " disable_pass
if [[ "$disable_pass" == "yes" ]]; then
    sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
    echo -e "${GREEN}✅ Password authentication disabled (SSH keys only)${NC}"
fi

# Restart SSH service (try different service names)
systemctl restart sshd 2>/dev/null || systemctl restart ssh

# ============================================
# 9. Create project directories
# ============================================
echo -e "${GREEN}📁 Creating project directories...${NC}"
mkdir -p "$PROJECT_DIR"
chown -R "$DEPLOY_USER:$DEPLOY_USER" "$PROJECT_DIR"

# Create necessary subdirectories
su - "$DEPLOY_USER" -c "mkdir -p $PROJECT_DIR/{nginx/conf.d,certbot/{conf,www},backend/uploads}"

echo -e "${GREEN}✅ Project directory created: $PROJECT_DIR${NC}"

# ============================================
# 10. Install Certbot
# ============================================
echo -e "${GREEN}🔐 Installing Certbot...${NC}"
snap install core
snap refresh core
snap install --classic certbot
ln -sf /snap/bin/certbot /usr/bin/certbot
echo -e "${GREEN}✅ Certbot installed${NC}"

# ============================================
# 11. Setup swap (2GB)
# ============================================
echo -e "${GREEN}💾 Setting up 2GB swap...${NC}"
if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' | tee -a /etc/fstab
    
    # Configure swappiness
    sysctl vm.swappiness=10
    echo 'vm.swappiness=10' >> /etc/sysctl.conf
    
    echo -e "${GREEN}✅ 2GB swap created${NC}"
else
    echo -e "${YELLOW}Swap already exists${NC}"
fi

# ============================================
# 12. Create deployment helper scripts
# ============================================
echo -e "${GREEN}📜 Creating deployment scripts...${NC}"

# Quick deploy script
cat > "$DEPLOY_HOME/deploy.sh" << 'EOFSCRIPT'
#!/bin/bash
set -e
cd /var/www/elevator-ecommerce
echo "🔄 Pulling latest changes..."
git pull origin main
echo "🐳 Rebuilding containers..."
docker compose down
docker compose up -d --build --remove-orphans
echo "🔄 Running migrations..."
docker compose exec -T backend npx prisma migrate deploy
echo "🧹 Cleaning up..."
docker system prune -f
echo "✅ Deployment complete!"
docker compose ps
EOFSCRIPT

chmod +x "$DEPLOY_HOME/deploy.sh"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/deploy.sh"

# Logs helper
cat > "$DEPLOY_HOME/logs.sh" << 'EOFSCRIPT'
#!/bin/bash
cd /var/www/elevator-ecommerce
docker compose logs -f --tail=100 "$@"
EOFSCRIPT

chmod +x "$DEPLOY_HOME/logs.sh"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/logs.sh"

# Status check script
cat > "$DEPLOY_HOME/status.sh" << 'EOFSCRIPT'
#!/bin/bash
cd /var/www/elevator-ecommerce
echo "📊 Container Status:"
docker compose ps
echo ""
echo "💾 Disk Usage:"
df -h | grep -E '^/dev/'
echo ""
echo "🧠 Memory Usage:"
free -h
echo ""
echo "🌐 Network Ports:"
sudo netstat -tlnp | grep -E ':(80|443|4422|3306)'
EOFSCRIPT

chmod +x "$DEPLOY_HOME/status.sh"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/status.sh"

# ============================================
# 13. Create .bashrc aliases
# ============================================
cat >> "$DEPLOY_HOME/.bashrc" << 'EOFRC'

# Elevator E-commerce aliases
alias d='cd /var/www/elevator-ecommerce'
alias dc='docker compose'
alias dcl='docker compose logs -f'
alias dps='docker compose ps'
alias deploy='~/deploy.sh'
alias logs='~/logs.sh'
alias status='~/status.sh'
EOFRC

chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_HOME/.bashrc"

# ============================================
# Final summary
# ============================================
clear
echo -e "${GREEN}"
cat << "EOF"
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║     ✅ VPS SETUP COMPLETE - ELEVATOR E-COMMERCE           ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
EOF
echo -e "${NC}"

VPS_IP=$(hostname -I | awk '{print $1}')

echo -e "${YELLOW}📋 Setup Summary:${NC}"
echo "  ✅ User: $DEPLOY_USER (with sudo)"
echo "  ✅ Docker & Docker Compose installed"
echo "  ✅ Firewall: ports 22, 80, 443 open"
echo "  ✅ SSH secured"
echo "  ✅ Fail2Ban enabled"
echo "  ✅ 2GB swap configured"
echo "  ✅ Project directory: $PROJECT_DIR"
echo "  ✅ Helper scripts created"
echo ""
echo -e "${RED}⚠️  IMPORTANT - SAVE THESE CREDENTIALS:${NC}"
echo "  SSH Login: ssh $DEPLOY_USER@$VPS_IP"
echo "  Password: $DEPLOY_PASSWORD"
echo "  Project Dir: $PROJECT_DIR"
echo ""
echo -e "${YELLOW}🔐 Next Steps:${NC}"
echo ""
echo "1️⃣  Test SSH login:"
echo "   ssh $DEPLOY_USER@$VPS_IP"
echo ""
echo "2️⃣  Add your SSH key (from your local machine):"
echo "   ssh-copy-id $DEPLOY_USER@$VPS_IP"
echo ""
echo "3️⃣  Clone repository:"
echo "   cd $PROJECT_DIR"
echo "   git clone https://github.com/MahmoodMakhloof/elevator-ecommerce.git ."
echo ""
echo "4️⃣  Configure environment:"
echo "   cp .env.production.example .env.production"
echo "   nano .env.production"
echo ""
echo "5️⃣  Update domains in nginx config:"
echo "   nano nginx/conf.d/elevator.conf"
echo ""
echo "6️⃣  Get SSL certificates (replace domains):"
echo "   sudo certbot certonly --standalone \\"
echo "     -d montralifts.com \\"
echo "     -d www.montralifts.com \\"
echo "     -d api.montralifts.com \\"
echo "     -d trader.montralifts.com \\"
echo "     -d admin.montralifts.com \\"
echo "     --email mahmoodmakhloof1998@gmail.com --agree-tos"
echo ""
echo "7️⃣  Start application:"
echo "   docker compose up -d"
echo ""
echo -e "${GREEN}📝 Useful Commands (as $DEPLOY_USER):${NC}"
echo "  deploy      - Deploy latest code"
echo "  logs        - View container logs"
echo "  status      - Check system status"
echo "  d           - cd to project directory"
echo "  dc          - docker compose shortcut"
echo ""
echo -e "${GREEN}🎉 Your VPS is ready for deployment!${NC}"
echo ""