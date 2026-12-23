export const SETTINGS_ID = 'site';

export interface Settings {
  readonly _id: typeof SETTINGS_ID;
  readonly site_name: string;
  readonly description: string;
  readonly registration_open: boolean;
  readonly comments_open: boolean;
  readonly version: number;
  /** Internal admin membership serialization counter. Never exposed or edited. */
  readonly access_revision: number;
  readonly updated_at: Date;
}

export type SettingsPatch = Partial<Pick<Settings, 'site_name' | 'description' | 'registration_open' | 'comments_open'>>;

export const DEFAULT_SETTINGS: Omit<Settings, 'updated_at'> = {
  _id: SETTINGS_ID, site_name: 'kbog', description: 'A place to write and read.', registration_open: true, comments_open: true,
  version: 1, access_revision: 1,
};
