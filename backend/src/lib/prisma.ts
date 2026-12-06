import "dotenv/config";
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client.js'

const connectionString = process.env.DIRECT_DB_URL ?? process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('Set DIRECT_DB_URL or DATABASE_URL to connect to PostgreSQL.')
}

const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

export { prisma }
