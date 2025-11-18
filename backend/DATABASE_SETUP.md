# Database Setup Guide - MySQL/MariaDB

## 🗄️ Database Choice

The project uses **MySQL/MariaDB**. Both work identically with Prisma, but we recommend **MariaDB** for:
- Better open-source support
- Improved performance
- More features
- Better compatibility

## 🚀 Quick Setup

### Option 1: Using Existing MySQL/MariaDB

1. **Create the database:**
   ```bash
   # Connect to MySQL/MariaDB
   mysql -u root -p
   
   # Create database
   CREATE DATABASE elevator_marketplace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   
   # Exit
   exit;
   ```

2. **Update `.env` file:**
   ```env
   DATABASE_URL="mysql://root:your_password@localhost:3306/elevator_marketplace"
   ```
   
   Replace:
   - `root` with your MySQL username
   - `your_password` with your MySQL password
   - `3306` with your MySQL port (default is 3306)

3. **Run migrations:**
   ```bash
   npm run prisma:migrate
   ```

### Option 2: Using Docker (Recommended for Development)

1. **Start MySQL container:**
   ```bash
   docker run --name elevator-mysql \
     -e MYSQL_ROOT_PASSWORD=password \
     -e MYSQL_DATABASE=elevator_marketplace \
     -p 3306:3306 \
     -d mysql:8.0
   ```

   Or for MariaDB:
   ```bash
   docker run --name elevator-mariadb \
     -e MYSQL_ROOT_PASSWORD=password \
     -e MYSQL_DATABASE=elevator_marketplace \
     -p 3306:3306 \
     -d mariadb:10.11
   ```

2. **Update `.env` file:**
   ```env
   DATABASE_URL="mysql://root:password@localhost:3306/elevator_marketplace"
   ```

3. **Run migrations:**
   ```bash
   npm run prisma:migrate
   ```

## 📝 Connection String Format

```
mysql://[username]:[password]@[host]:[port]/[database]
```

Examples:
- Local MySQL: `mysql://root:password@localhost:3306/elevator_marketplace`
- Remote MySQL: `mysql://user:pass@192.168.1.100:3306/elevator_marketplace`
- With SSL: `mysql://user:pass@host:3306/db?sslmode=require`

## 🔧 Prisma Commands

```bash
# Generate Prisma Client
npm run prisma:generate

# Create and run migration
npm run prisma:migrate

# Open Prisma Studio (database GUI)
npm run prisma:studio

# Reset database (WARNING: deletes all data)
npx prisma migrate reset
```

## 🗃️ Database Schema

The schema includes:
- **User** - User accounts (ADMIN, TRADER, CUSTOMER)
- **TraderProfile** - Trader/vendor profiles
- **Category** - Product categories (hierarchical)
- **Product** - Products with images, pricing
- **ProductImage** - Product images
- **Order** - Customer orders
- **OrderItem** - Order line items
- **Review** - Product/trader reviews
- **Favorite** - User wishlist
- **Address** - Shipping addresses

## 🔍 Full-Text Search

For full-text search in MySQL/MariaDB, you can:

1. **Use LIKE queries** (already implemented in ProductsService)
2. **Add FULLTEXT indexes** manually:
   ```sql
   ALTER TABLE products ADD FULLTEXT(name, description);
   ```
   
   Then use in queries:
   ```sql
   SELECT * FROM products 
   WHERE MATCH(name, description) AGAINST('search term' IN NATURAL LANGUAGE MODE);
   ```

## 🛠️ Troubleshooting

### Connection Refused
- Check MySQL/MariaDB is running: `mysql -u root -p`
- Verify port (default: 3306)
- Check firewall settings

### Access Denied
- Verify username and password
- Check user permissions:
  ```sql
  GRANT ALL PRIVILEGES ON elevator_marketplace.* TO 'your_user'@'localhost';
  FLUSH PRIVILEGES;
  ```

### Character Set Issues
- Ensure database uses `utf8mb4`:
  ```sql
  ALTER DATABASE elevator_marketplace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  ```

### Migration Errors
- Reset if needed: `npx prisma migrate reset`
- Check Prisma schema syntax
- Verify database connection

## 📊 Database Management Tools

- **Prisma Studio**: `npm run prisma:studio`
- **phpMyAdmin**: Web-based MySQL admin
- **MySQL Workbench**: Official MySQL GUI
- **DBeaver**: Universal database tool
- **TablePlus**: Modern database GUI

## 🔒 Security Best Practices

1. **Use strong passwords**
2. **Create dedicated database user** (not root)
3. **Limit user permissions** to only needed databases
4. **Use SSL** for production connections
5. **Regular backups**

## 📦 Backup & Restore

### Backup
```bash
mysqldump -u root -p elevator_marketplace > backup.sql
```

### Restore
```bash
mysql -u root -p elevator_marketplace < backup.sql
```

---

**Ready to use MySQL/MariaDB!** 🚀

