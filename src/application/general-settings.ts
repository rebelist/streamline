import type { SettingsRepository } from '../domain/repositories';
import type { GeneralSettings } from '../shared/schemas';

export function defaultGeneralSettings(timeZone: string): GeneralSettings {
  return {
    timeZone,
    holidayRegion: 'DE',
    workdayStart: '08:00',
    workdayEnd: '18:00',
    workdayHours: 8,
    workDays: [1, 2, 3, 4, 5],
    historyMonths: 12,
    syncIntervalHours: 0,
  };
}

export function loadGeneralSettings(settings: SettingsRepository, systemTimeZone: string): GeneralSettings {
  return settings.getGeneral() ?? defaultGeneralSettings(systemTimeZone);
}
