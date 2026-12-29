import { DateTime } from 'luxon';

/** Decides which calendar days count as working days, given as `YYYY-MM-DD`. */
export interface WorkCalendar {
  isWorkingDay(isoDate: string): boolean;
}

export interface WorkSchedule {
  timeZone: string;
  /** `HH:MM` */
  startsAt: string;
  /** `HH:MM` */
  endsAt: string;
  hoursPerDay: number;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function nextDate(isoDate: string): string {
  return new Date(Date.parse(isoDate) + DAY_MS).toISOString().slice(0, 10);
}

/** Measures durations in working days, counting only working hours on working days. */
export class WorkingTimeCalculator {
  constructor(
    private readonly calendar: WorkCalendar,
    private readonly schedule: WorkSchedule,
  ) {
    if (schedule.startsAt >= schedule.endsAt) {
      throw new Error('Workday must start before it ends.');
    }
    if (schedule.hoursPerDay <= 0) {
      throw new Error('Workday duration must be positive.');
    }
  }

  get hoursPerDay(): number {
    return this.schedule.hoursPerDay;
  }

  get timeZone(): string {
    return this.schedule.timeZone;
  }

  isWorkingDayAt(ms: number): boolean {
    return this.calendar.isWorkingDay(this.dateOf(ms));
  }

  workingDaysBetween(startMs: number, endMs: number): number {
    if (startMs > endMs) {
      throw new Error('The start must not be after the end.');
    }

    const firstDate = this.dateOf(startMs);
    const lastDate = this.dateOf(endMs);
    let hours = 0;

    for (let date = firstDate; date <= lastDate; date = nextDate(date)) {
      if (!this.calendar.isWorkingDay(date)) {
        continue;
      }
      if (date !== firstDate && date !== lastDate) {
        hours += this.schedule.hoursPerDay;
        continue;
      }

      const from = Math.max(startMs, this.timeOn(date, this.schedule.startsAt));
      const to = Math.min(endMs, this.timeOn(date, this.schedule.endsAt));
      hours += Math.min(Math.max(0, to - from) / HOUR_MS, this.schedule.hoursPerDay);
    }

    return hours / this.schedule.hoursPerDay;
  }

  private dateOf(ms: number): string {
    return DateTime.fromMillis(ms, { zone: this.schedule.timeZone }).toFormat('yyyy-MM-dd');
  }

  private timeOn(isoDate: string, clock: string): number {
    return DateTime.fromISO(`${isoDate}T${clock}`, { zone: this.schedule.timeZone }).toMillis();
  }
}
