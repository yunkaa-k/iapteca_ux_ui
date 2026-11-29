import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/catalog/count/route';
import { catalogQuery } from '@/lib/catalog';
import { connectDB, MedicationModel } from '@/lib/db';

vi.mock('@/lib/db', () => ({ connectDB: vi.fn(), MedicationModel: { countDocuments: vi.fn() } }));
beforeEach(() => { vi.resetAllMocks(); });

describe('catalog filter preview count', () => {
  it('counts the same search and filters as the catalog without pagination', async () => {
    vi.mocked(MedicationModel.countDocuments).mockResolvedValue(21);
    const params = new URLSearchParams('search=ібупрофен&form=tablets&prescription=not-required&maxPrice=10000&page=2&limit=1');
    const response = await GET(new Request(`http://localhost/api/catalog/count?${params}`));
    expect(MedicationModel.countDocuments).toHaveBeenCalledWith(catalogQuery(params).filter);
    expect(await response.json()).toEqual({ total: 21 });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('reports failure rather than claiming there are no matching products', async () => {
    vi.mocked(connectDB).mockRejectedValue(new Error('private connection details'));
    const response = await GET(new Request('http://localhost/api/catalog/count'));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Не вдалося підрахувати товари.' });
  });
});
