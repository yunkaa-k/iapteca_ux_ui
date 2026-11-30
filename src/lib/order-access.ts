import { createHash } from 'node:crypto';
import { getAuthUser } from './auth';

export const guestOrderCookie = (id: string) => 'iapteca-order-' + id;

export async function orderAccess(req: Request, id: string) {
  const user = await getAuthUser();
  const cookie = req.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(guestOrderCookie(id) + '='))?.split('=')[1];
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') || cookie;
  const guest = token && /^[a-f0-9]{64}$/.test(token)
    ? { user: { $exists: false }, guestPaymentTokenHash: createHash('sha256').update(token).digest('hex') } : undefined;
  return user && guest ? { $or: [{ user: user._id }, guest] } : user ? { user: user._id } : guest;
}
