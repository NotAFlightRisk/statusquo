import type { Adapter } from './types';
import type { Level } from '#lib/types.js';
import { worst } from '#lib/status.js';
import { at, fetchJson, webLink } from '../http';

const COMPONENT: Level[] = ['unknown', 'operational', 'degraded', 'partial', 'major'];
const SCHEDULE = ['scheduled', 'in_progress', 'completed'];

// Cachet's incident status is a lifecycle (investigating/identified/watching/fixed), not a
// severity, so there is no impact to report. Fixed is 4.
const FIXED = 4;

interface RawComponent {
  id: number;
  name: string;
  description?: string;
  status: number;
}

interface RawIncident {
  id: number;
  name: string;
  status: number;
  is_resolved?: boolean;
  message?: string;
  occurred_at?: string | null;
  created_at: string;
  updated_at?: string;
  scheduled_at?: string | null;
  permalink?: string;
}

interface RawSchedule {
  id: number;
  name: string;
  status: number;
  scheduled_at: string;
  completed_at?: string | null;
}

// Cachet sends "2026-08-29 12:00:00", sometimes already carrying an offset
const stamp = (value: string) => {
  const iso = value.replace(' ', 'T');
  return /[Zz]$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
};

const list = <T>(value: { data?: T[] } | null) => (Array.isArray(value?.data) ? value.data : []);

/** Cachet, self-hosted and common on smaller providers. Numeric status codes, hence the arrays. */
export const cachet: Adapter = {
  id: 'cachet',
  label: 'Cachet',
  async load(base) {
    const raw = await fetchJson<{ data?: RawComponent[] }>(
      at(base, '/api/v1/components?per_page=100')
    );
    if (!Array.isArray(raw?.data)) return null;

    const components = raw.data.map((entry) => ({
      id: String(entry.id),
      name: entry.name,
      description: entry.description || undefined,
      level: COMPONENT[entry.status] ?? 'unknown'
    }));

    const [incidents, schedules] = await Promise.all([
      fetchJson<{ data?: RawIncident[] }>(
        at(base, '/api/v1/incidents?sort=id&order=desc&per_page=50')
      ),
      fetchJson<{ data?: RawSchedule[] }>(
        at(base, '/api/v1/schedules?sort=id&order=desc&per_page=50')
      )
    ]);
    const all = list(incidents);

    return {
      name: '',
      level: worst(components.map((entry) => entry.level)),
      summary: '',
      components,
      incidents: all
        .filter((entry) => !entry.scheduled_at)
        .map((entry) => {
          const resolved = entry.is_resolved ?? entry.status === FIXED;
          const started = stamp(entry.occurred_at ?? entry.created_at);
          return {
            id: String(entry.id),
            title: entry.name,
            level: 'unknown',
            status: resolved ? 'resolved' : 'investigating',
            resolved,
            startedAt: started,
            endedAt: resolved ? stamp(entry.updated_at ?? entry.created_at) : null,
            url: webLink(base, entry.permalink),
            updates: entry.message ? [{ at: started, status: 'update', body: entry.message }] : []
          };
        }),
      maintenances: [
        ...all
          .filter((entry) => entry.scheduled_at)
          .map((entry) => ({
            id: String(entry.id),
            title: entry.name,
            status: 'scheduled',
            startsAt: stamp(entry.scheduled_at as string),
            endsAt: null,
            url: webLink(base, entry.permalink),
            updates: []
          })),
        ...list(schedules).map((entry) => ({
          id: `schedule-${entry.id}`,
          title: entry.name,
          status: SCHEDULE[entry.status] ?? 'scheduled',
          startsAt: stamp(entry.scheduled_at),
          endsAt:
            entry.completed_at && entry.completed_at > entry.scheduled_at
              ? stamp(entry.completed_at)
              : null,
          updates: []
        }))
      ]
    };
  }
};
