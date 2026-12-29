import Holidays from 'date-holidays';
import type { WorkCalendar } from '../../domain/working-time';

const DAY_MS = 86_400_000;

/** Working days are the chosen weekdays, minus the public holidays of a country or region. */
export class HolidayCalendar implements WorkCalendar {
  private readonly holidays: Holidays;
  private readonly workDays: Set<number>;
  private readonly cache = new Map<number, Set<string>>();

  /**
   * @param region A country code such as `DE`, optionally with a subdivision such as `DE-BY`.
   * @param workDays ISO weekdays, 1 for Monday to 7 for Sunday.
   */
  constructor(region: string, workDays: number[]) {
    const [country = '', state] = region.split('-');
    if (!(country in new Holidays().getCountries())) {
      throw new Error(`No public holiday calendar found for region ${region}.`);
    }
    this.holidays = state ? new Holidays(country, state) : new Holidays(country);
    this.workDays = new Set(workDays);
  }

  isWorkingDay(isoDate: string): boolean {
    const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay() || 7;
    if (!this.workDays.has(weekday)) {
      return false;
    }
    return !this.holidaysIn(Number(isoDate.slice(0, 4))).has(isoDate);
  }

  private holidaysIn(year: number): Set<string> {
    let dates = this.cache.get(year);
    if (!dates) {
      dates = new Set();
      for (const holiday of this.holidays.getHolidays(year)) {
        if (holiday.type !== 'public') {
          continue;
        }
        const first = Date.parse(`${holiday.date.slice(0, 10)}T00:00:00Z`);
        const length = Math.max(1, Math.round((holiday.end.getTime() - holiday.start.getTime()) / DAY_MS));
        for (let offset = 0; offset < length; offset += 1) {
          dates.add(new Date(first + offset * DAY_MS).toISOString().slice(0, 10));
        }
      }
      this.cache.set(year, dates);
    }
    return dates;
  }
}
