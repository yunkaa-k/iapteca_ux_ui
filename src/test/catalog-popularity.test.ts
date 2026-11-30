import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogQuery, catalogSortValue } from '@/lib/catalog';
const mocks = vi.hoisted(() => ({ aggregate: vi.fn(), find: vi.fn(), sort: vi.fn(), skip: vi.fn(), limit: vi.fn(), lean: vi.fn() }));
vi.mock('@/lib/db', () => ({ MedicationModel: { aggregate: mocks.aggregate, find: mocks.find } }));
import { catalogProducts } from '@/lib/catalog-products';
beforeEach(() => {
  vi.clearAllMocks(); mocks.aggregate.mockResolvedValue([]);
  mocks.find.mockReturnValue({ sort: mocks.sort }); mocks.sort.mockReturnValue({ skip: mocks.skip });
  mocks.skip.mockReturnValue({ limit: mocks.limit }); mocks.limit.mockReturnValue({ lean: mocks.lean }); mocks.lean.mockResolvedValue([]);
});
describe('catalogue popularity sorting', () => {
  it('defaults to popularity and normalizes unsupported sort values consistently', () => {
    expect(catalogQuery(new URLSearchParams()).sortBy).toBe('popular');
    expect(catalogSortValue('unknown')).toBe('popular');
    expect(catalogQuery(new URLSearchParams('sort=price_asc')).sort).toEqual({ price: 1, _id: 1 });
  });
  it('ranks all matching products before pagination and hides its calculated field', async () => {
    const query = catalogQuery(new URLSearchParams('sort=popular&category=Біль&search=ібупрофен&prescription=not-required&page=2&limit=2'));
    await catalogProducts(query);
    expect(mocks.aggregate).toHaveBeenCalledWith([
      { $match: query.filter },
      { $set: { _catalogPopularity: { $switch: { branches: expect.arrayContaining([
        { case: { $eq: ['$name', 'Нурофен 200 мг №24'] }, then: 0 },
        { case: { $eq: ['$name', 'Ібупрофен-Дарниця №20'] }, then: 1 },
        { case: { $eq: ['$name', 'Парацетамол 500 мг №10'] }, then: 2 },
        { case: { $eq: ['$name', 'Ібупрофен 400 мг №20'] }, then: 10 },
      ]), default: 11 } } } },
      { $sort: { _catalogPopularity: 1, name: 1, _id: 1 } }, { $skip: 2 }, { $limit: 2 }, { $unset: '_catalogPopularity' },
    ]);
    expect(mocks.find).not.toHaveBeenCalled();
  });
  it.each(['price_asc', 'price_desc'])('preserves normal database sorting for %s', async sort => {
    const query = catalogQuery(new URLSearchParams({ sort }));
    await catalogProducts(query);
    expect(mocks.sort).toHaveBeenCalledWith(query.sort);
    expect(mocks.aggregate).not.toHaveBeenCalled();
  });
});
