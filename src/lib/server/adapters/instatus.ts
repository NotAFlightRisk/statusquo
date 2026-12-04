import type { Adapter } from './types';
import type { Level } from '#lib/types.js';
import { levelFromText, worst } from '#lib/status.js';
import { at, fetchJson } from '../http';
import { loadFeedItems, splitFeedItems } from './feed';

const STATUS: Record<string, Level> = {
  UP: 'operational',
  HASISSUES: 'degraded',
  UNDERMAINTENANCE: 'maintenance'
};

const COMPONENT: Record<string, Level> = {
  OPERATIONAL: 'operational',
  DEGRADEDPERFORMANCE: 'degraded',
  PARTIALOUTAGE: 'partial',
  MAJOROUTAGE: 'major',
  UNDERMAINTENANCE: 'maintenance'
};

interface RawComponent {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  group?: { name?: string } | null;
}

/** Instatus. Components come from JSON, but history only exists as a feed. */
export const instatus: Adapter = {
  id: 'instatus',
  label: 'Instatus',
  async load(base) {
    const summary = await fetchJson<{ page?: { name?: string; status?: string } }>(
      at(base, '/summary.json')
    );
    if (!summary?.page?.status) return null;

    const raw = await fetchJson<{ components?: RawComponent[] }>(at(base, '/v2/components.json'));
    const source = Array.isArray(raw?.components) ? raw.components : [];
    const components = source.map((entry) => ({
      id: entry.id,
      name: entry.name,
      description: entry.description ?? undefined,
      level: COMPONENT[entry.status] ?? levelFromText(entry.status),
      group: entry.group?.name ?? undefined
    }));

    const status = summary.page.status;
    const parts = worst(components.map((c) => c.level));
    const items = await loadFeedItems(base);

    return {
      name: summary.page.name ?? '',
      level: parts === 'operational' ? (STATUS[status] ?? levelFromText(status)) : parts,
      summary: '',
      components,
      ...splitFeedItems(items)
    };
  }
};
