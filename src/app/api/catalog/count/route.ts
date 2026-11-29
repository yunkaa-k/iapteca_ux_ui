import { NextResponse } from 'next/server';
import { connectDB, MedicationModel } from '@/lib/db';
import { catalogQuery } from '@/lib/catalog';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const { filter } = catalogQuery(new URL(request.url).searchParams);
    await connectDB();
    const total = await MedicationModel.countDocuments(filter);
    return NextResponse.json({ total }, { headers });
  } catch {
    return NextResponse.json({ error: 'Не вдалося підрахувати товари.' }, { status: 503, headers });
  }
}
