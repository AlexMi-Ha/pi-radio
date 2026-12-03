import { Mode } from "./State";

export interface MaxTempReading {
    tempC: number;
    reachedAt: Date;
    mode: Mode;
}
