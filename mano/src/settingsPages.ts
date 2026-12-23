import { t } from './i18n';

/** Ajustes: its pages and their names, for the bar at the top of the sheet. Apart from
 * DisplaySettings.tsx, which loads only when the tab opens. */
export type SettingsPage = 'home' | 'photos' | 'videos' | 'quality' | 'language' | 'help';
export const SETTINGS_TITLE: Record<SettingsPage, () => string> = { home: () => t('Ajustes'), photos: () => t('Cómo se ven tus fotos'), videos: () => t('Vídeos'), quality: () => t('Calidad e iCloud'), language: () => t('Idioma'), help: () => t('Ayuda y trucos') };
export const SETTINGS_PAGES = Object.keys(SETTINGS_TITLE) as SettingsPage[];
