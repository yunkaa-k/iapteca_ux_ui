import { describe, it, expect } from 'vitest';
import bcrypt from 'bcrypt';
import { createStatusAccount, validateConfig } from '../../scripts/seed-status-account.mjs';

const config = { email: 'statuses@iapteca.test', password: 'TestPassword123!' };
const equals = (a, b) => a?.toString() === b?.toString();
const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => key === '$or'
  ? value.some(part => matches(doc, part))
  : value?.$gte !== undefined ? doc[key] >= value.$gte : equals(doc[key], value));
function database() {
  const records = { users: [], orders: [], medications: [] };
  return {
    records,
    db: { collection: name => ({
      findOne: async filter => records[name].find(doc => matches(doc, filter)),
      insertOne: async doc => { records[name].push(doc); },
      updateOne: async (filter, update) => {
        const doc = records[name].find(item => matches(item, filter));
        if (!doc) return { modifiedCount: 0 };
        for (const [key, increment] of Object.entries(update.$inc)) doc[key] += increment;
        return { modifiedCount: 1 };
      },
    }) },
    startSession: async () => ({ withTransaction: async callback => callback(), endSession: async () => {} }),
  };
}

describe('status account fixtures', () => {
  it('creates a login-compatible customer, all six statuses and isolated inventory', async () => {
    const connection = database();
    await createStatusAccount(connection, config);
    const { users, orders, medications } = connection.records;
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe('CUSTOMER');
    expect(await bcrypt.compare(config.password, users[0].password)).toBe(true);
    expect(orders.map(order => order.status)).toEqual(['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'SHIPPED', 'COMPLETED', 'CANCELLED']);
    expect(orders.every(order => order.user === users[0]._id.toString())).toBe(true);
    expect(orders.find(order => order.status === 'SHIPPED').checkout.delivery.method).toBe('courier');
    expect(medications[0]).toMatchObject({ inventoryOnly: true, stock: 95 });
  });

  it('preserves password, changed statuses and stock when repeated', async () => {
    const connection = database();
    await createStatusAccount(connection, config);
    connection.records.orders[0].status = 'CANCELLED';
    const passwordHash = connection.records.users[0].password;
    const result = await createStatusAccount(connection, { ...config, password: 'AnotherPassword123!' });
    expect(result).toEqual({ accountCreated: false, ordersCreated: 0, ordersPreserved: 6 });
    expect(connection.records.orders[0].status).toBe('CANCELLED');
    expect(connection.records.users[0].password).toBe(passwordHash);
    expect(connection.records.medications[0].stock).toBe(95);
  });

  it('refuses to take over an existing unrelated account', async () => {
    const connection = database();
    connection.records.users.push({ _id: 'existing', email: config.email });
    await expect(createStatusAccount(connection, config)).rejects.toThrow('ExistingAccountConflict');
    expect(connection.records.orders).toHaveLength(0);
    expect(connection.records.medications).toHaveLength(0);
  });

  it('rejects external targets and real email addresses before any database connection', () => {
    const env = { SEED_ACCOUNT_PASSWORD: config.password, MONGODB_URI: 'mongodb://test:test@mongo:27017/iapteca?replicaSet=rs0&authSource=iapteca&directConnection=true' };
    expect(validateConfig(env, ['--docker']).email).toBe(config.email);
    expect(() => validateConfig({ ...env, MONGODB_URI: env.MONGODB_URI.replace('@mongo:', '@example.com:') }, ['--docker'])).toThrow('UnexpectedDatabase');
    expect(() => validateConfig({ ...env, SEED_ACCOUNT_EMAIL: 'owner@example.com' }, ['--docker'])).toThrow('UseTestEmail');
  });
});
