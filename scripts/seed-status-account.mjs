import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';

const fixtureKey = 'iapteca-status-account-v1';
const statuses = ['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'SHIPPED', 'COMPLETED', 'CANCELLED'];
const stableId = (email, key) => new mongoose.Types.ObjectId(createHash('sha256').update(`${fixtureKey}:${email}:${key}`).digest('hex').slice(0, 24));

export function validateConfig(env, args) {
  if (args.some(arg => !['--docker', '--apply'].includes(arg))) throw Error('UnknownArgument');
  const email = (env.SEED_ACCOUNT_EMAIL || 'statuses@iapteca.test').trim().toLowerCase();
  const password = env.SEED_ACCOUNT_PASSWORD || '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.test$/.test(email)) throw Error('UseTestEmail');
  if (password.length < 8 || Buffer.byteLength(password) > 72) throw Error('PasswordRequired');
  const target = new URL(env.MONGODB_URI);
  const allowedHosts = args.includes('--docker') ? ['mongo'] : ['localhost', '127.0.0.1'];
  if (target.protocol !== 'mongodb:' || !allowedHosts.includes(target.hostname) || (target.port && target.port !== '27017') || target.pathname !== '/iapteca' || target.searchParams.get('replicaSet') !== 'rs0' || target.searchParams.get('authSource') !== 'iapteca' || (args.includes('--docker') && target.searchParams.get('directConnection') !== 'true')) throw Error('UnexpectedDatabase');
  return { email, password, uri: env.MONGODB_URI, apply: args.includes('--apply') };
}

export async function createStatusAccount(connection, { email, password }) {
  const db = connection.db;
  const users = db.collection('users'), orders = db.collection('orders'), medications = db.collection('medications');
  const userId = stableId(email, 'user'), inventoryId = stableId(email, 'inventory');
  const session = await connection.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const owner = await users.findOne({ $or: [{ email }, { _id: userId }] }, { session });
      if (owner && (owner.fixtureKey !== fixtureKey || owner.email !== email || owner._id.toString() !== userId.toString())) throw Error('ExistingAccountConflict');
      const inventory = await medications.findOne({ _id: inventoryId }, { session });
      if (inventory && (inventory.fixtureKey !== fixtureKey || inventory.inventoryOnly !== true)) throw Error('InventoryConflict');
      for (const status of statuses) {
        const order = await orders.findOne({ _id: stableId(email, status) }, { session });
        if (order && (order.fixtureKey !== fixtureKey || order.user !== userId.toString() || order.items?.length !== 1 || order.items[0].medication !== inventoryId.toString())) throw Error('OrderConflict');
      }
      const now = new Date();
      if (!owner) await users.insertOne({
        _id: userId, email, password: await bcrypt.hash(password, 10),
        name: 'Тестовий покупець', firstName: 'Тестовий', lastName: 'Покупець',
        role: 'CUSTOMER', isBanned: false, fixtureKey, createdAt: now, updatedAt: now,
      }, { session });
      // Separate hidden inventory: cancellation never increases real catalog stock.
      if (!inventory) await medications.insertOne({
        _id: inventoryId, fixtureKey, name: 'Нурофен 200 мг №24',
        description: '200 мг · 24 табл.', price: 145, stock: 100,
        image: '/images/home/product-nurofen-200.png', category: 'Тестовий склад',
        manufacturer: 'Тестові дані', inventoryOnly: true, requiresPrescription: false,
        isDeleted: false, createdAt: now, updatedAt: now,
      }, { session });
      let created = 0;
      for (const [index, status] of statuses.entries()) {
        const _id = stableId(email, status);
        if (await orders.findOne({ _id }, { session })) continue;
        const courier = status === 'SHIPPED', fee = courier ? 59 : 0;
        const date = new Date(now.getTime() - index * 3600000);
        await orders.insertOne({
          _id, fixtureKey, user: userId.toString(), status, subtotal: 145, total: 145 + fee,
          items: [{ medication: inventoryId.toString(), name: 'Нурофен 200 мг №24', description: '200 мг · 24 табл.', image: '/images/home/product-nurofen-200.png', quantity: 1, price: 145 }],
          checkout: {
            contact: { name: 'Тестовий покупець', phone: '+380670000000', email },
            delivery: courier ? { method: 'courier', city: 'Харків', address: 'Тестова адреса, 1', fee } : { method: 'pickup', pharmacyId: 'center', pharmacyName: 'iApteca · Центр', address: 'вул. Центральна, 12', fee },
            payment: 'on-receipt',
          },
          createdAt: date, updatedAt: date,
        }, { session });
        if (status !== 'CANCELLED') {
          const reserved = await medications.updateOne({ _id: inventoryId, fixtureKey, inventoryOnly: true, stock: { $gte: 1 } }, { $inc: { stock: -1 } }, { session });
          if (reserved.modifiedCount !== 1) throw Error('FixtureStockUnavailable');
        }
        created++;
      }
      result = { accountCreated: !owner, ordersCreated: created, ordersPreserved: 6 - created };
    });
    return result;
  } finally { await session.endSession(); }
}

async function main() {
  const args = process.argv.slice(2);
  let connection;
  try {
    if (!args.includes('--docker')) (await import('dotenv')).config({ path: '.env.local', quiet: true });
    const config = validateConfig(process.env, args);
    if (!config.apply) {
      console.log('Preview: one test account and six orders: ' + statuses.join(', ') + '. Pass --apply to write. No database connection made.');
      return;
    }
    connection = await mongoose.createConnection(config.uri, { autoIndex: false, serverSelectionTimeoutMS: 5000 }).asPromise();
    const hello = await connection.db.admin().command({ hello: 1 });
    if (hello.setName !== 'rs0' || hello.isWritablePrimary !== true) throw Error('ExpectedPrimary');
    const result = await createStatusAccount(connection, config);
    console.log(`Status account ready: account created ${result.accountCreated}; orders created ${result.ordersCreated}; preserved ${result.ordersPreserved}. Password and existing states were not reset.`);
  } catch {
    console.error('Status account seed stopped. Check test email, password (8+ characters, up to 72 bytes), database target, PRIMARY and fixture collisions. No credentials printed.');
    process.exitCode = 1;
  } finally { if (connection) await connection.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
