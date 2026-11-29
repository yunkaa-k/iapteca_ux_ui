'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Select as SelectPrimitive } from 'radix-ui';
import { useRouter, useSearchParams } from 'next/navigation';
import { Slider } from 'radix-ui';
import { SlidersHorizontal, ChevronDown, ArrowDownUp, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select';
import { catalogAgeLabel, catalogAgeOptions, catalogCategoryOrder, catalogDosages, catalogProductCount, catalogQuery, catalogResultCount, catalogSelects, dosageForms, type CatalogFacets } from '@/lib/catalog';
import type { Category } from '@/lib/types';
import styles from './Catalog.module.css';
import { CatalogSearch } from './CatalogSearch';
import { MobilePanel } from './MobilePanel';
import { useIsMobile } from '@/lib/useIsMobile';

function CatalogSelect({ id, label, value, placeholder, options, onChange, disabled }: { id: string; label: string; value: string; placeholder: string; options: { value: string; label: string }[]; onChange: (value: string) => void; disabled?: boolean }) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const entries = value && !options.some((option) => option.value === value) ? [...options, { value, label: value }] : options;
  if (isMobile) return <>
    <button type="button" id={id} className={`${styles.select} ${styles.mobileSelect}`} aria-label={label} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => setOpen(true)}>{entries.find(entry => entry.value === value)?.label || placeholder}<ChevronDown size={16} aria-hidden="true" /></button>
    <MobilePanel title={label} sheet open={open} onOpenChange={setOpen}>
      <div role="radiogroup" aria-label={label}>{[{ value: '', label: placeholder }, ...entries].map(entry => <button type="button" className={styles.mobileOption} key={entry.value} role="radio" aria-checked={value === entry.value} onClick={() => { onChange(entry.value); setOpen(false); }}>{entry.label}{value === entry.value && <Check size={20} aria-hidden="true" />}</button>)}</div>
    </MobilePanel>
  </>;
  return (
    <Select value={value || '__all__'} onValueChange={(next) => onChange(next === '__all__' ? '' : next)} disabled={disabled}>
      <SelectTrigger id={id} className={styles.select} aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectPrimitive.Portal><SelectPrimitive.Content position="popper" side="bottom" align="start" sideOffset={4} avoidCollisions={false} className={styles.filterMenu}>
        <SelectPrimitive.Viewport className={styles.filterMenuViewport}>{[{ value: '__all__', label: placeholder }, ...entries.filter(entry => entry.value && entry.value !== '__all__')].map(entry => <SelectPrimitive.Item key={entry.value} value={entry.value} className={styles.filterOption}>
          <SelectPrimitive.ItemText>{entry.label}</SelectPrimitive.ItemText>
        </SelectPrimitive.Item>)}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content></SelectPrimitive.Portal>
    </Select>
  );
}

function CatalogSort({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  return <Select value={value} onValueChange={onChange} disabled={disabled}>
    <SelectTrigger id="catalog-sort" className={styles.select} aria-label="Сортування товарів"><SelectValue>{value === 'price_desc' ? 'За ціною: спочатку дорожчі' : value === 'newest' ? 'Спочатку нові' : 'За ціною: спочатку дешевші'}</SelectValue></SelectTrigger>
    <SelectPrimitive.Portal><SelectPrimitive.Content position="popper" side="bottom" align="end" sideOffset={4} className={styles.sortMenu}>
      <SelectPrimitive.Viewport>{[{ value: 'price_asc', label: 'Спочатку дешевші' }, { value: 'price_desc', label: 'Спочатку дорожчі' }].map(option => <SelectPrimitive.Item className={styles.sortOption} value={option.value} key={option.value}>
        <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText><SelectPrimitive.ItemIndicator><Image src="/images/catalog/sort-check.svg" width={20} height={20} alt="" /></SelectPrimitive.ItemIndicator>
      </SelectPrimitive.Item>)}</SelectPrimitive.Viewport>
    </SelectPrimitive.Content></SelectPrimitive.Portal>
  </Select>;
}

function PriceFilter({ min, max, bound, disabled, apply }: { min: number; max: number; bound: number; disabled: boolean; apply: (min: number, max: number) => void }) {
  const [low, setLow] = useState(String(min));
  const [high, setHigh] = useState(String(max));
  const [error, setError] = useState('');
  function commit() {
    const start = Number(low);
    const end = Number(high);
    if (!low.trim() || !high.trim() || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
      setError('Вкажіть коректний діапазон ціни.');
      return;
    }
    setError('');
    if (start !== min || end !== max) apply(start, end);
  }
  const rangeMax = Math.max(bound, Number(high) || 0, Number(low) || 0);
  const rangeLow = Math.max(0, Math.min(Number(low) || 0, rangeMax));
  const rangeHigh = Math.max(rangeLow, Number(high) || 0);
  return (
    <form className={styles.priceFilter} onSubmit={(event) => { event.preventDefault(); commit(); }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commit(); }}>
      <Slider.Root className={styles.range} min={0} max={rangeMax} step={1} value={[rangeLow, rangeHigh]} disabled={disabled} onValueChange={([start, end]) => { setLow(String(start)); setHigh(String(end)); setError(''); }} onValueCommit={([start, end]) => { if (start !== min || end !== max) apply(start, end); }}>
        <Slider.Track className={styles.rangeTrack}><Slider.Range className={styles.rangeSelected} /></Slider.Track>
        <Slider.Thumb className={styles.rangeThumb} aria-label="Нижня межа ціни" aria-valuetext={`${rangeLow} грн`} />
        <Slider.Thumb className={styles.rangeThumb} aria-label="Верхня межа ціни" aria-valuetext={`${rangeHigh} грн`} />
      </Slider.Root>
      <div className={styles.priceInputs}>
        <label className={styles.priceField}><span>Від</span><Input aria-label="Мінімальна ціна" type="number" min="0" step="0.01" value={low} disabled={disabled} aria-invalid={!!error} aria-describedby={error ? 'price-error' : undefined} onChange={(event) => setLow(event.target.value)} /><span>грн</span></label>
        <label className={styles.priceField}><span>До</span><Input aria-label="Максимальна ціна" type="number" min="0" step="0.01" value={high} disabled={disabled} aria-invalid={!!error} aria-describedby={error ? 'price-error' : undefined} onChange={(event) => setHigh(event.target.value)} /><span>грн</span></label>
      </div>
      {error && <p className={styles.error} id="price-error" role="alert">{error}</p>}
    </form>
  );
}

function countQuery(value: string) {
  const params = new URLSearchParams(value);
  for (const key of ['sort', 'page', 'limit', '_revision']) params.delete(key);
  params.sort();
  return params.toString();
}

export function SearchAndFilters({ facets, categories, total, children, queryString }: { facets: CatalogFacets; categories: Category[]; total: number; children: ReactNode; queryString?: string }) {
  const router = useRouter();
  const browserParams = useSearchParams();
  const isMobile = useIsMobile();
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState<string | null>(null);
  const appliedParams = queryString ?? browserParams.toString();
  const [preview, setPreview] = useState<{ key: string; total?: number; failed?: boolean } | null>(null);
  // Filters and rendered server results must describe the same completed request.
  const params = new URLSearchParams(isMobile && filterOpen && filterDraft !== null ? filterDraft : queryString ?? browserParams.toString());
  const [pending, startTransition] = useTransition();
  const [advancedOpen, setAdvancedOpen] = useState(() =>
    ['dosage', 'packSize', 'prescription', 'onSale', ...catalogSelects.map(item => item.key)].some(key => params.has(key)),
  );
  const search = params.get('search') || '';
  const query = catalogQuery(new URLSearchParams(params.toString()));
  const min = query.minPrice ?? 0;
  const max = query.maxPrice ?? facets.maxPrice;
  const appliedCountQuery = countQuery(appliedParams);
  const draftCountQuery = countQuery(params.toString());
  const previewTotal = draftCountQuery === appliedCountQuery ? total : preview?.key === draftCountQuery ? preview.total : undefined;
  const previewFailed = draftCountQuery !== appliedCountQuery && preview?.key === draftCountQuery && preview.failed;
  const counting = previewTotal === undefined && !previewFailed;

  useEffect(() => {
    if (!isMobile || !filterOpen || draftCountQuery === appliedCountQuery) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalog/count?${draftCountQuery}`, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('CountUnavailable');
        const data = await response.json() as { total: number };
        if (!Number.isSafeInteger(data.total) || data.total < 0) throw new Error('InvalidCount');
        if (active) setPreview({ key: draftCountQuery, total: data.total });
      } catch {
        if (active && !controller.signal.aborted) setPreview({ key: draftCountQuery, failed: true });
      }
    }, 200);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [isMobile, filterOpen, draftCountQuery, appliedCountQuery]);
  const orderedCategories = [...categories].sort((a, b) => {
    const order = (name: string) => { const index = catalogCategoryOrder.findIndex(value => value === name); return index < 0 ? catalogCategoryOrder.length : index; };
    return order(a.name) - order(b.name) || a.name.localeCompare(b.name, 'uk');
  });

  function pushCatalog(next: URLSearchParams) {
    // Distinguish repeated filter navigations in Next 16's client route cache.
    // This internal parameter is ignored by catalogQuery and filter chips.
    next.set('_revision', crypto.randomUUID());
    startTransition(() => router.push(`/catalog?${next}`, { scroll: false }));
  }
  function navigate(changes: Record<string, string | string[] | null>) {
    const next = new URLSearchParams(params.toString());
    next.delete('_revision');
    next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      for (const entry of Array.isArray(value) ? value : value ? [value] : []) next.append(key, entry);
    }
    const current = new URLSearchParams(params.toString());
    current.delete('_revision');
    if (next.toString() === current.toString()) return;
    if (isMobile && filterOpen) { setFilterDraft(next.toString()); return; }
    pushCatalog(next);
  }
  function toggle(key: string, value: string, checked: boolean) {
    const selected = params.getAll(key);
    navigate({ [key]: checked ? [...selected.filter((entry) => entry !== value), value] : selected.filter((entry) => entry !== value) });
  }
  function resetFilters() {
    const next = new URLSearchParams(search ? { search } : {});
    if (isMobile && filterOpen) { setFilterDraft(next.toString()); return; }
    pushCatalog(next);
  }
  const chipLabels: Record<string, string> = { category: 'Категорія', form: 'Форма', dosage: 'Дозування', packSize: 'Упаковка', prescription: 'Рецептурність', inStock: 'Лише в наявності', minPrice: 'Від', maxPrice: 'До', onSale: 'Акційні товари', ...Object.fromEntries(catalogSelects.map((item) => [item.key, item.label])) };
  const chips = Array.from(params.entries()).filter(([key, value]) => key in chipLabels && value !== '' && !(['inStock', 'onSale'].includes(key) && value !== 'true'));
  const checkRow = (key: string, value: string, label: string) => (
    <label className={styles.checkRow} key={`${key}-${value}`}>
      <Checkbox checked={params.getAll(key).includes(value)} disabled={pending} onCheckedChange={(checked) => toggle(key, value, checked === true)} />
      <span>{label}</span>
    </label>
  );

  function openFilters(open: boolean) {
    setFilterOpen(open);
    setFilterDraft(open ? queryString ?? browserParams.toString() : null);
  }
  const filterContent = <>
          <div className={styles.filterHeading}><h2>Фільтри</h2><button className={styles.textButton} type="button" disabled={pending || !chips.length} onClick={resetFilters}>Скинути фільтри</button></div>
          <div className={styles.group}><label htmlFor="catalog-category">Категорія</label><CatalogSelect id="catalog-category" label="Категорія" value={params.get('category') || ''} placeholder="Усі категорії" options={orderedCategories.map((category) => ({ value: category.name, label: category.name }))} onChange={(value) => navigate({ category: value })} disabled={pending} /></div>
          <fieldset className={styles.group}><legend>Лікарська форма</legend>{dosageForms.map((form) => checkRow('form', form.value, isMobile ? form.label : `${form.label} (${facets.forms[form.value] || 0})`))}</fieldset>
          <fieldset className={styles.group}><legend>Наявність</legend>{checkRow('inStock', 'true', 'Лише в наявності')}</fieldset>
          <div className={styles.group}><h3>Ціна, грн</h3><PriceFilter key={`${min}:${max}`} min={Math.max(0, min)} max={max} bound={facets.maxPrice} disabled={pending} apply={(low, high) => navigate({ minPrice: low > 0 ? String(low) : null, maxPrice: high < facets.maxPrice || params.has('maxPrice') ? String(high) : null })} /></div>
          <details className={styles.advanced} open={advancedOpen} onToggle={event => setAdvancedOpen(event.currentTarget.open)}>
            <summary><SlidersHorizontal size={16} aria-hidden="true" /><span>Додаткові фільтри</span><ChevronDown className={styles.advancedChevron} size={16} aria-hidden="true" /></summary>
            <div className={styles.advancedContent}>
              <fieldset className={styles.group}><legend>Дозування</legend>{catalogDosages.map((dose) => checkRow('dosage', dose, dose))}</fieldset>
              <fieldset className={styles.group}><legend>Кількість в упаковці</legend>{(facets.packSize.length ? facets.packSize : ['12', '20', '24', '10', '30', '100']).map((pack) => checkRow('packSize', pack, `№${pack}`))}</fieldset>
              <fieldset className={styles.group}><legend>Рецептурність</legend>{checkRow('prescription', 'not-required', 'Без рецепта')}{checkRow('prescription', 'required', 'Рецептурні')}</fieldset>
              {catalogSelects.map(({ key, label, placeholder }) => <div className={styles.group} key={key}><label htmlFor={`filter-${key}`}>{label}</label><CatalogSelect id={`filter-${key}`} label={label} placeholder={placeholder} value={key === 'ageGroup' ? catalogAgeLabel(params.get(key) || '') || params.get(key) || '' : params.get(key) || ''} options={(key === 'ageGroup' ? catalogAgeOptions(facets[key]) : facets[key]).map((value) => ({ value, label: value }))} onChange={(value) => navigate({ [key]: value })} disabled={pending} />{key === 'ageGroup' && <p className={styles.hint}>Точні вікові та вагові обмеження дивіться в інструкції.</p>}</div>)}
              <fieldset className={styles.group}><legend>Пропозиції</legend>{checkRow('onSale', 'true', 'Акційні товари')}</fieldset>
            </div>
          </details>
        </>;
  const sortOptions = [{ value: 'price_asc', label: 'Спочатку дешевші' }, { value: 'price_desc', label: 'Спочатку дорожчі' }];
  const sortLabel = sortOptions.find(option => option.value === params.get('sort'))?.label || 'Спочатку дешевші';
  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumbs} aria-label="Навігаційний шлях"><Link href="/">Головна</Link><span aria-hidden="true">/</span>{isMobile && search ? <><Link href="/catalog">Каталог</Link><span aria-hidden="true">/</span><span aria-current="page">Пошук</span></> : <span aria-current="page">Каталог</span>}</nav>
      <header className={styles.heading}><h1>{isMobile && search ? 'Результати пошуку' : 'Каталог товарів'}</h1>{!(isMobile && search) && <p>Знаходьте препарати та уточнюйте результати за допомогою фільтрів</p>}</header>
      <div className={styles.searchRow}>
        <CatalogSearch key={search} initialValue={search} disabled={pending} onSearch={(value, form) => navigate({ search: value || null, ...(form ? { form } : {}) })} onCategory={(category) => navigate({ category, search: null })} onBrowseCatalog={() => pushCatalog(new URLSearchParams())} />
      </div>
      {isMobile && search && <p className={styles.searchSummary} role="status">{pending ? 'Оновлюємо результати…' : `За запитом «${search}» знайдено ${catalogProductCount(total)}`}</p>}
      <div className={styles.mobileToolbar}>
        <button type="button" onClick={() => openFilters(true)} aria-haspopup="dialog">Фільтри{chips.length > 0 ? ` · ${chips.length}` : ''}<SlidersHorizontal size={16} aria-hidden="true" /></button>
        <button type="button" onClick={() => setSortOpen(true)} aria-haspopup="dialog">{sortLabel}<ArrowDownUp size={16} aria-hidden="true" /></button>
      </div>
      <MobilePanel title="Фільтри" open={filterOpen && isMobile} onOpenChange={openFilters} action={<button type="button" onClick={resetFilters}>Скинути</button>} footer={<button type="button" className={styles.mobileApply} disabled={pending || counting} onClick={() => { const next = new URLSearchParams(params); openFilters(false); pushCatalog(next); }}>{counting ? 'Підраховуємо…' : previewTotal === undefined ? 'Показати товари' : `Показати ${catalogProductCount(previewTotal)}`}</button>}>
        <div className={styles.filterFields}>{filterContent}</div>
        {previewFailed && <p className={styles.error} role="alert">Не вдалося підрахувати товари. Можна застосувати фільтри без попереднього підрахунку.</p>}
      </MobilePanel>
      <MobilePanel title="Сортування" sheet open={sortOpen && isMobile} onOpenChange={setSortOpen}>
        <div role="radiogroup" aria-label="Сортування товарів">{sortOptions.map(option => <button type="button" className={styles.mobileOption} role="radio" aria-checked={(params.get('sort') || 'price_asc') === option.value} key={option.value} onClick={() => { navigate({ sort: option.value }); setSortOpen(false); }}>{option.label}{(params.get('sort') || 'price_asc') === option.value && <Check size={20} aria-hidden="true" />}</button>)}</div>
      </MobilePanel>
      <div className={styles.layout}>
        {!isMobile && <aside className={styles.sidebar} aria-label="Фільтри каталогу">{filterContent}</aside>}

        <div className={styles.main} aria-busy={pending}>
          {!(isMobile && search) && <div className={styles.resultsHeading}><div><h2>{isMobile && query.filter.category ? String(query.filter.category) : search ? 'Результати пошуку' : chips.length ? 'Результати фільтрації' : 'Усі товари'}</h2><p role="status">{pending ? 'Оновлюємо результати…' : isMobile && query.filter.category ? catalogProductCount(total) : catalogResultCount(total)}</p></div><div className={styles.sort}><CatalogSort value={params.get('sort') || 'price_asc'} onChange={(value) => navigate({ sort: value })} disabled={pending} /></div></div>}
          {chips.length > 0 && <div className={styles.chips} aria-label="Застосовані фільтри">{chips.map(([key, value]) => {
            const display = key === 'form' ? dosageForms.find((form) => form.value === value)?.label || value : key === 'prescription' ? value === 'required' ? 'Рецептурні' : 'Без рецепта' : key === 'ageGroup' ? catalogAgeLabel(value) || value : value;
            const label = key === 'inStock' || key === 'onSale' ? chipLabels[key] : `${chipLabels[key]}: ${display}${key.endsWith('Price') ? ' грн' : ''}`;
            return <button className={styles.chip} key={`${key}-${value}`} type="button" disabled={pending} aria-label={`Прибрати фільтр: ${label}`} onClick={() => toggle(key, value, false)}>{label}<span aria-hidden="true">×</span></button>;
          })}</div>}
          {children}
        </div>
      </div>
    </div>
  );
}
