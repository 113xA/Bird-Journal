import { dateField, parseLocal, timeField } from './time';

describe('parseLocal', () => {
  it('parses valid local date and time', () => {
    const d = parseLocal('2026-05-01', '8:05');
    expect(d && [dateField(d), timeField(d)]).toEqual(['2026-05-01', '08:05']);
  });
  it('rejects impossible dates and bad formats', () => {
    expect(parseLocal('2026-02-30', '08:00')).toBeNull();
    expect(parseLocal('2026-05-01', '25:00')).toBeNull();
    expect(parseLocal('01/05/2026', '08:00')).toBeNull();
  });
});
