import type { PipelineStage } from 'mongoose';
import { MedicationModel } from './db';
import { catalogPopularityOrder, type catalogQuery } from './catalog';
import type { Medication } from './types';

export async function catalogProducts(query: ReturnType<typeof catalogQuery>, page = query.page): Promise<Medication[]> {
  const skip = (page - 1) * query.limit;
  if (query.sortBy !== 'popular') return MedicationModel.find(query.filter).sort(query.sort).skip(skip).limit(query.limit).lean();
  // Rank the complete filtered result before pagination; never reorder only
  // the current page or mutate the stored catalogue to implement sorting.
  const pipeline: PipelineStage[] = [
    { $match: query.filter },
    { $set: { _catalogPopularity: { $switch: {
      branches: catalogPopularityOrder.map((name, rank) => ({ case: { $eq: ['$name', name] }, then: rank })),
      default: catalogPopularityOrder.length,
    } } } },
    { $sort: query.sort }, { $skip: skip }, { $limit: query.limit },
    { $unset: '_catalogPopularity' },
  ];
  return MedicationModel.aggregate(pipeline);
}
