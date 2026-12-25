import { t } from './i18n';

/** Where «Personas» is, for the bar at the top of the sheet. Apart from PeoplePanel.tsx, which loads only
 * when its part opens. `face`: the one touched, when it comes from a photo. */
export type PeoplePage = { at: 'home' } | { at: 'person'; id: string } | { at: 'group'; faces: number[]; touched?: boolean } | { at: 'ask'; id: string };
export const PEOPLE_HOME: PeoplePage = { at: 'home' };
/** The page of a person already says their name, large. */
export const peopleTitle = (page: PeoplePage, name: string) => page.at === 'ask' ? name : page.at === 'group' ? t('¿Quién es?') : '';
/** The step back: from the questions to the person, from anywhere else to the start. */
export const peopleBack = (page: PeoplePage): PeoplePage => page.at === 'ask' ? { at: 'person', id: page.id } : PEOPLE_HOME;
