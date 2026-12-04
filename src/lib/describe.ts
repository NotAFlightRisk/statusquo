import type { Board, Service } from './types';
import { LEVELS, isDown } from './status';

export type Group = 'trouble' | 'unreadable' | 'maintenance' | 'unclear' | 'clean';

/** What a board's headline is about, worst first, and who it names. */
export function verdict(services: Service[]): { group: Group; names: string[] } {
  const named = (keep: (service: Service) => boolean) =>
    services.filter(keep).map((service) => service.name);
  const troubled = named((service) => isDown(service.level));
  if (troubled.length) return { group: 'trouble', names: troubled };
  if (services.every((service) => service.error)) return { group: 'unreadable', names: [] };
  const servicing = named((service) => service.level === 'maintenance');
  if (servicing.length) return { group: 'maintenance', names: servicing };
  const unclear = named((service) => service.level === 'unknown');
  return unclear.length ? { group: 'unclear', names: unclear } : { group: 'clean', names: [] };
}

function summary(services: Service[]): string {
  const { group, names } = verdict(services);
  const list = names.join(', ');
  if (group === 'trouble') return `${list} reporting trouble`;
  if (group === 'unreadable') return 'nothing readable just now';
  if (group === 'maintenance') return `${list} under maintenance`;
  if (group === 'unclear') return `no clear status from ${list}`;
  return 'everything running clean';
}

/** One sentence that works as a meta description, an RSS title and a social card. */
export function boardDescription(board: Board): string {
  const names = board.services.map((service) => service.name);
  const list =
    names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
  return `${list}: ${summary(board.services)}. Combined status, incident history and scheduled maintenance.`;
}

export const boardTitle = (board: Board): string => `${board.title} · ${LEVELS[board.level].label}`;
