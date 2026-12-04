import { describe, expect, it } from 'vitest';
import { boardDescription, verdict } from '../src/lib/describe';
import type { Board, Level, Service } from '../src/lib/types';

const board = (...services: [string, Level][]) =>
  ({ services: services.map(([name, level]) => ({ name, level })) }) as Board;

describe('boardDescription', () => {
  it('stops calling a board clean when a station has no clear status', () => {
    expect(boardDescription(board(['GitHub', 'operational']))).toContain(
      'everything running clean'
    );
    expect(
      boardDescription(board(['GitHub', 'operational'], ['example.com', 'unknown']))
    ).toContain('no clear status from example.com');
  });

  it('names stations under maintenance rather than calling them clean', () => {
    const text = boardDescription(board(['GitHub', 'operational'], ['Confluent', 'maintenance']));
    expect(text).toContain('Confluent under maintenance');
    expect(text).not.toContain('running clean');
  });

  it('leads with trouble over stations it cannot read', () => {
    const text = boardDescription(board(['Slack', 'major'], ['example.com', 'unknown']));
    expect(text).toContain('Slack reporting trouble');
    expect(text).not.toContain('example.com reporting');
  });

  it('owns up when it could read nothing, rather than naming every station', () => {
    const services = ['a.example', 'b.example'].map(
      (name) => ({ name, level: 'unknown', error: 'No status API or feed found here.' }) as Service
    );
    expect(verdict(services)).toEqual({ group: 'unreadable', names: [] });
    expect(boardDescription({ services } as Board)).toContain('nothing readable just now');
  });
});
