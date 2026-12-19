import "dotenv/config";
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client.js'

const connectionString = process.env.DIRECT_DB_URL || process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('Set DATABASE_URL or DIRECT_DB_URL for the Prisma connection.')
}

const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

export { prisma }
