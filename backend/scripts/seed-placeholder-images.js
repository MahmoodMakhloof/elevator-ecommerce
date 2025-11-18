/*
  Seed placeholder files for any ProductImage records that point to /uploads/<filename>
  If a referenced file is missing from backend/uploads, this script will create a placeholder PNG file
  (by copying the placeholder.svg as .png using a simple PNG wrapper isn't needed — we'll create a tiny PNG-like placeholder using sharp if available, otherwise copy SVG with the same filename).

  Run: node backend/scripts/seed-placeholder-images.js
*/

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
    try {
        const images = await prisma.productImage.findMany({ where: { url: { contains: '/uploads/' } } });
        if (!images.length) {
            console.log('No product images pointing to /uploads found.');
            process.exit(0);
        }

        const uploadsDir = path.join(__dirname, '..', 'uploads');
        if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

        const placeholderSrc = path.join(uploadsDir, 'placeholder.svg');
        const placeholderExists = fs.existsSync(placeholderSrc);
        if (!placeholderExists) {
            console.warn('placeholder.svg missing; creating a minimal placeholder.svg');
            fs.writeFileSync(placeholderSrc, '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" rx="12" fill="#f3f4f6"/></svg>');
        }

        for (const img of images) {
            try {
                const url = img.url;
                const filename = url.split('/').pop();
                if (!filename) continue;
                const dest = path.join(uploadsDir, filename);
                if (!fs.existsSync(dest)) {
                    // copy placeholder.svg to dest (preserve extension)
                    fs.copyFileSync(placeholderSrc, dest);
                    console.log('Created placeholder for', filename);
                } else {
                    console.log('File exists:', filename);
                }
            } catch (err) {
                console.error('Error processing image', img.id, err.message);
            }
        }

        console.log('Done.');
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

run();
