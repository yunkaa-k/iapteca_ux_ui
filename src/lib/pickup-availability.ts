// A fixed local scenario, not a per-pharmacy inventory system. Neither global
// stock nor prices are changed. Keep the rule shared by checkout and its API.
export function hasCommonPickupPharmacy(items: readonly { name?: string; slug?: string; kind?: string }[]) {
  const nurofen = items.some(item => item.name === 'Нурофен 200 мг №24');
  const travelKit = items.some(item => item.kind === 'bundle' && (item.slug === 'travel' || item.name === 'Аптечка «Для подорожі»'));
  return !(nurofen && travelKit);
}
