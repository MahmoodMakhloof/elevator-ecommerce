const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Starting database seeding...');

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
                    description: 'Elevator doors and door frames',
                    descriptionAr: 'أبواب المصاعد والإطارات',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Cables & Ropes',
                    nameAr: 'الكابلات والحبال',
                    slug: 'cables-ropes',
                    description: 'Steel cables and suspension ropes',
                    descriptionAr: 'الكابلات الفولاذية وحبال التعليق',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Motors & Machines',
                    nameAr: 'المحركات والآلات',
                    slug: 'motors-machines',
                    description: 'Elevator motors and machine equipment',
                    descriptionAr: 'محركات المصاعد والمعدات الآلية',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Control Systems',
                    nameAr: 'أنظمة التحكم',
                    slug: 'control-systems',
                    description: 'Electronic control and safety systems',
                    descriptionAr: 'أنظمة التحكم الإلكترونية والأمان',
                },
            }),
            prisma.category.create({
                data: {
                    name: 'Hydraulic Parts',
                    nameAr: 'الأجزاء الهيدروليكية',
                    slug: 'hydraulic-parts',
                    description: 'Hydraulic pumps and cylinders',
                    descriptionAr: 'المضخات والأسطوانات الهيدروليكية',
                },
            }),
        ]);

        console.log(`✅ Created ${categories.length} categories`);

        // 2. Create Admin User
        console.log('👤 Creating admin user...');
        const admin = await prisma.user.create({
            data: {
                email: 'admin@montralifts.com',
                password: await bcrypt.hash('Admin@123', 10),
                firstName: 'Admin',
                lastName: 'User',
                role: 'ADMIN',
                phone: '+201001234567',
                isVerified: true,
            },
        });
        console.log(`✅ Created admin: ${admin.email}`);

        // 3. Create Trader Users and Profiles
        console.log('🏪 Creating trader users...');
        const traders = [];
        for (let i = 0; i < 3; i++) {
            const trader = await prisma.user.create({
                data: {
                    email: `trader${i + 1}@example.com`,
                    password: await bcrypt.hash('Trader@123', 10),
                    firstName: ['Ahmed', 'Fatima', 'Omar'][i],
                    lastName: ['Hassan', 'Mohamed', 'Ibrahim'][i],
                    role: 'TRADER',
                    phone: `+2010${String(i + 1).padStart(8, '0')}`,
                    isVerified: true,
                    traderProfile: {
                        create: {
                            companyName: [
                                'Elite Elevator Parts',
                                'Modern Lift Solutions',
                                'Precision Engineering',
                            ][i],
                            companyNameAr: [
                                'الأجزاء المتقدمة للمصاعد',
                                'حلول المصاعد الحديثة',
                                'الهندسة الدقيقة',
                            ][i],
                            description: [
                                'Premium elevator components supplier',
                                'Specialized in mechanical parts',
                                'High-quality electronic components',
                            ][i],
                            descriptionAr: [
                                'موردو أجزاء المصاعد المتميزة',
                                'متخصصة في الأجزاء الميكانيكية',
                                'مكونات إلكترونية عالية الجودة',
                            ][i],
                            location: ['Cairo, Egypt', 'Alexandria, Egypt', 'Giza, Egypt'][i],
                            rating: [4.5, 4.2, 4.8][i],
                            totalOrders: 0,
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
        const itemsData = [
            {
                name: 'Automatic Sliding Door',
                nameAr: 'باب انزلاق آلي',
                description: 'Modern automatic sliding door system',
                descriptionAr: 'نظام باب انزلاق آلي حديث',
                categoryId: categories[0].id,
                brand: 'KONE',
                specifications: { width: 1000, height: 2100, material: 'Stainless Steel', weight: 150 },
            },
            {
                name: 'Manual Gated Door',
                nameAr: 'باب شبكي يدوي',
                description: 'Traditional manual gated safety door',
                descriptionAr: 'باب أمان شبكي تقليدي يدوي',
                categoryId: categories[0].id,
                brand: 'Schindler',
                specifications: { width: 800, height: 2000, material: 'Carbon Steel', weight: 120 },
            },
            {
                name: 'Steel Suspension Cable',
                nameAr: 'كابل تعليق فولاذي',
                description: 'High-strength steel suspension cables',
                descriptionAr: 'كابلات تعليق فولاذية عالية المقاومة',
                categoryId: categories[1].id,
                brand: 'ThyssenKrupp',
                specifications: { diameter: 16, tensileStrength: 1770, length: 1000, weight: 2000 },
            },
            {
                name: 'Traction Motor 5.5kW',
                nameAr: 'محرك جر 5.5 كيلوواط',
                description: 'Standard traction motor for mid-range elevators',
                descriptionAr: 'محرك جر قياسي للمصاعد المتوسطة',
                categoryId: categories[2].id,
                brand: 'Otis',
                specifications: { power: 5500, voltage: 380, frequency: 50, weight: 180 },
            },
            {
                name: 'Modernization Control Panel',
                nameAr: 'لوحة تحكم التحديث',
                description: 'Complete electronic control system',
                descriptionAr: 'نظام تحكم إلكتروني كامل',
                categoryId: categories[3].id,
                brand: 'Fujitec',
                specifications: { inputs: 32, outputs: 16, voltage: 220, weight: 50 },
            },
            {
                name: 'Hydraulic Pump Unit',
                nameAr: 'وحدة المضخة الهيدروليكية',
                description: 'Variable displacement hydraulic pump',
                descriptionAr: 'مضخة هيدروليكية متغيرة الإزاحة',
                categoryId: categories[4].id,
                brand: 'Eaton',
                specifications: { displacement: 42, maxPressure: 280, volume: 50, weight: 120 },
            },
        ];

        const items = [];
        for (const itemData of itemsData) {
            const item = await prisma.item.create({
                data: {
                    ...itemData,
                    images: [`https://via.placeholder.com/300x300?text=${itemData.name.replace(/\s/g, '')}`],
                },
            });
            items.push(item);
        }

        console.log(`✅ Created ${items.length} items`);

        // 5. Create Supplier Listings
        console.log('🛒 Creating supplier listings...');
        const listings = [];
        for (let i = 0; i < items.length; i++) {
            const listing = await prisma.supplierListing.create({
                data: {
                    itemId: items[i].id,
                    supplierId: traders[i % traders.length].traderProfile.id,
                    minPrice: Math.random() * 5000 + 1000,
                    maxPrice: Math.random() * 15000 + 5000,
                    stock: Math.floor(Math.random() * 100) + 10,
                    leadTimeDays: Math.floor(Math.random() * 30) + 5,
                    status: 'ACTIVE',
                },
            });
            listings.push(listing);
        }

        console.log(`✅ Created ${listings.length} supplier listings`);

        // 6. Create Customer Users
        console.log('👥 Creating customer users...');
        const customers = [];
        const customerData = [
            { firstName: 'Mohammed', lastName: 'Ali', email: 'customer1@example.com', phone: '+201004444444' },
            { firstName: 'Layla', lastName: 'Khaled', email: 'customer2@example.com', phone: '+201005555555' },
        ];

        for (const cData of customerData) {
            const customer = await prisma.user.create({
                data: {
                    ...cData,
                    password: await bcrypt.hash('Customer@123', 10),
                    role: 'CUSTOMER',
                    isVerified: true,
                },
            });
            customers.push(customer);
        }

        console.log(`✅ Created ${customers.length} customers`);

        // 7. Create Reviews
        console.log('⭐ Creating reviews...');
        const reviews = [];
        for (let i = 0; i < 2; i++) {
            const review = await prisma.review.create({
                data: {
                    rating: i === 0 ? 5 : 4,
                    comment: i === 0 ? 'Excellent product quality and fast delivery!' : 'Good quality, reasonable price',
                    commentAr: i === 0 ? 'جودة المنتج ممتازة والتوصيل سريع!' : 'جودة جيدة، سعر معقول',
                    userId: customers[i].id,
                    itemId: items[i].id,
                    traderProfileId: traders[i].traderProfile.id,
                },
            });
            reviews.push(review);
        }

        console.log(`✅ Created ${reviews.length} reviews`);

        console.log('\n✨ Database seeding completed successfully!');
        console.log('\n📊 Summary:');
        console.log(`   - Categories: ${categories.length}`);
        console.log(`   - Users: ${1 + traders.length + customers.length} (1 admin + ${traders.length} traders + ${customers.length} customers)`);
        console.log(`   - Items: ${items.length}`);
        console.log(`   - Supplier Listings: ${listings.length}`);
        console.log(`   - Reviews: ${reviews.length}`);

        console.log('\n🔐 Test Credentials:');
        console.log('   Admin:');
        console.log('     Email: admin@montralifts.com');
        console.log('     Password: Admin@123');
        console.log('\n   Traders:');
        traders.forEach((trader, i) => {
            console.log(`     ${i + 1}. Email: ${trader.email}`);
            console.log(`        Password: Trader@123`);
        });
        console.log('\n   Customers:');
        customers.forEach((customer, i) => {
            console.log(`     ${i + 1}. Email: ${customer.email}`);
            console.log(`        Password: Customer@123`);
        });

    } catch (error) {
        console.error('❌ Error seeding database:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
