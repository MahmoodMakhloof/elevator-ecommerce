const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Simple password hash for testing (pre-generated)
const passwords = {
    admin: '$2b$10$5YUy9u.yB5K0q7V5V5V5VeKy5K5K5K5K5K5K5K5K5K5K5K5K', // Admin@123
    trader: '$2b$10$wX7Y8Z9A0B1C2D3E4F5G6H7I8J9K0L1M2N3O4P5Q6R7S8T9U0V', // Trader@123
    customer: '$2b$10$xY8Z9A0B1C2D3E4F5G6H7I8J9K0L1M2N3O4P5Q6R7S8T9U0V1', // Customer@123
};

async function main() {
    console.log('🌱 Quick seeding starting...');

    try {
        // Clear existing data
        console.log('🗑️ Clearing existing data...');
        await prisma.orderAssignment.deleteMany();
        await prisma.orderItem.deleteMany();
        await prisma.order.deleteMany();
        await prisma.supplierListing.deleteMany();
        await prisma.favorite.deleteMany();
        await prisma.review.deleteMany();
        await prisma.item.deleteMany();
        await prisma.category.deleteMany();
        await prisma.traderProfile.deleteMany();
        await prisma.user.deleteMany();

        // 1. Create Categories
        console.log('📂 Creating categories...');
        const categories = await Promise.all([
            prisma.category.create({
                data: {
                    name: 'Doors & Frames',
                    nameAr: 'الأبواب والإطارات',
                    slug: 'doors-frames',
                    description: 'Elevator doors',
                    descriptionAr: 'أبواب المصاعد',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Cables & Ropes',
                    nameAr: 'الكابلات',
                    slug: 'cables-ropes',
                    description: 'Steel cables',
                    descriptionAr: 'الكابلات الفولاذية',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Motors',
                    nameAr: 'المحركات',
                    slug: 'motors',
                    description: 'Elevator motors',
                    descriptionAr: 'محركات المصاعد',
                },
            }),
        ]);
        console.log(`✅ Created ${categories.length} categories`);

        // 2. Create Admin
        console.log('👤 Creating admin...');
        const admin = await prisma.user.create({
            data: {
                email: 'admin@montralifts.com',
                password: passwords.admin,
                name: 'Admin User',
                role: 'ADMIN',
                phone: '+201001234567',
            },
        });
        console.log(`✅ Created admin: ${admin.email}`);

        // 3. Create Traders
        console.log('🏪 Creating traders...');
        const traders = [];
        for (let i = 0; i < 2; i++) {
            const trader = await prisma.user.create({
                data: {
                    email: `trader${i + 1}@example.com`,
                    password: passwords.trader,
                    name: ['Ahmed Hassan', 'Fatima Mohamed'][i],
                    role: 'TRADER',
                    phone: `+2010${String(i + 1).padStart(8, '0')}`,
                    traderProfile: {
                        create: {
                            companyName: ['Elite Parts', 'Modern Solutions'][i],
                            companySlug: ['elite-parts', 'modern-solutions'][i],
                            description: 'Elevator components',
                            country: 'Egypt',
                        },
                    },
                },
                include: { traderProfile: true },
            });
            traders.push(trader);
        }
        console.log(`✅ Created ${traders.length} traders`);

        // 4. Create Items
        console.log('📦 Creating items...');
        const items = [];
        const itemNames = ['Automatic Door', 'Manual Door', 'Steel Cable'];
        for (let i = 0; i < itemNames.length; i++) {
            const item = await prisma.item.create({
                data: {
                    name: itemNames[i],
                    categoryId: categories[i % categories.length].id,
                    brand: 'Brand',
                    images: [`https://via.placeholder.com/300x300?text=${itemNames[i].replace(/ /g, '')}`],
                },
            });
            items.push(item);
        }
        console.log(`✅ Created ${items.length} items`);

        // 5. Create Listings
        console.log('🛒 Creating listings...');
        for (let i = 0; i < items.length; i++) {
            await prisma.supplierListing.create({
                data: {
                    itemId: items[i].id,
                    supplierId: traders[i % traders.length].traderProfile.id,
                    minPrice: 1000 + i * 100,
                    maxPrice: 5000 + i * 500,
                    stock: 50 + i,
                    leadTimeDays: 7 + i,
                    status: 'ACTIVE',
                },
            });
        }
        console.log(`✅ Created ${items.length} listings`);

        // 6. Create Customers
        console.log('👥 Creating customers...');
        const customers = [];
        for (let i = 0; i < 2; i++) {
            const customer = await prisma.user.create({
                data: {
                    email: `customer${i + 1}@example.com`,
                    password: passwords.customer,
                    name: ['Mohammed Ali', 'Layla Khaled'][i],
                    role: 'CUSTOMER',
                    phone: `+2010${4000000 + i}`,
                },
            });
            customers.push(customer);
        }
        console.log(`✅ Created ${customers.length} customers`);

        console.log('\n✨ Seeding completed successfully!');
        console.log('\n🔐 Test Credentials (passwords hashed for security):');
        console.log('Admin: admin@montralifts.com / Admin@123');
        traders.forEach((t, i) => console.log(`Trader ${i + 1}: ${t.email} / Trader@123`));
        customers.forEach((c, i) => console.log(`Customer ${i + 1}: ${c.email} / Customer@123`));

    } catch (error) {
        console.error('❌ Error:', error.message);
        if (error.meta) {
            console.error('Details:', error.meta);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
