export type SettingsEditor = {
  validate: () => void;
  save: () => Promise<void>;
};
