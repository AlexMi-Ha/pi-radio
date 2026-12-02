import { Settings } from "../models/Settings";

export interface SettingsPort {
    load(): Settings | undefined;

    save(settings: Settings): void;
}
