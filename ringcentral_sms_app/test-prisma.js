require('dotenv').config({ path: '/home/ubuntu/ringcentral_sms_app/nextjs_space/.env' });

const { PrismaClient } = require('./nextjs_space/node_modules/@prisma/client');

console.log('PrismaClient:', typeof PrismaClient);

const prisma = new PrismaClient();

console.log('prisma object:', typeof prisma);
console.log('prisma.smsMessage:', typeof prisma.smsMessage);
console.log('prisma keys:', Object.keys(prisma).slice(0, 10));

prisma.$disconnect();
