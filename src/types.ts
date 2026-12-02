// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

/** The eight conditions, from fair to foul. */
export const CONDITIONS = ["sunny", "partly", "wind", "snow", "fog", "heat", "rain", "storm"] as const;
export type Condition = (typeof CONDITIONS)[number];

/** Severity for ordering and trends: higher is worse. */
export const SEVERITY: Record<Condition, number> = {
  sunny: 0, partly: 1, wind: 2, snow: 3, fog: 4, heat: 5, rain: 6, storm: 7,
};

export const CONDITION_NAME: Record<Condition, string> = {
  sunny: "Sunny", partly: "Partly cloudy", wind: "Windy", snow: "Snow",
  fog: "Fog", heat: "Heat wave", rain: "Rain", storm: "Thunderstorm",
};

export const CONDITION_MEANS: Record<Condition, string> = {
  sunny: "Green builds, well covered",
  partly: "A few flaky tests",
  wind: "Outdated dependencies",
  snow: "Frozen: no commits in 90 days",
  fog: "Low test coverage",
  heat: "Churn spike",
  rain: "Failing tests",
  storm: "Open incident",
};

/** Warnings need attention; advisories are worth knowing; the rest is fair. */
export type Level = "warning" | "advisory" | "fair";
export const LEVEL: Record<Condition, Level> = {
  storm: "warning", rain: "warning", heat: "warning",
  fog: "advisory", wind: "advisory", snow: "advisory",
  partly: "fair", sunny: "fair",
};

export const SOURCES = ["regions", "churn", "tests", "coverage", "incidents", "dependencies"] as const;
export type SourceName = (typeof SOURCES)[number];

// ---------------------------------------------------------------- inputs (the data contract)

export interface Manifest {
  subject?: string;
  as_of?: string;
  weeks?: string[];
  provenance?: Record<string, { source: string; fetched_at?: string }>;
}
export interface RegionsFile { regions: { id: string; paths: string[] }[] }
export interface ChurnFile {
  weeks: string[];
  /** last_commit_by_week: the last commit as of each week's end. Only calibration history needs it, to replay snow. */
  regions: Record<string, { weekly: number[]; last_commit_at: string | null; last_commit_by_week?: (string | null)[] }>;
}
export interface TestsFile { weeks: string[]; regions: Record<string, { test_files: number; failing: number[]; flaky: number[] }> }
export interface CoverageFile { weeks: string[]; regions: Record<string, number[]> }
export interface IncidentsFile { incidents: { id: string; region: string; opened_at: string; resolved_at?: string | null }[] }
/** weekly: outdated counts recorded in past weeks (null where none was recorded). Only calibration reads it, to grade wind. */
export interface DependenciesFile { regions: Record<string, { outdated: number; major_behind?: number; weekly?: (number | null)[] }> }

export interface Sources {
  manifest?: Manifest;
  regions?: RegionsFile;
  churn?: ChurnFile;
  tests?: TestsFile;
  coverage?: CoverageFile;
  incidents?: IncidentsFile;
  dependencies?: DependenciesFile;
}

// ---------------------------------------------------------------- outputs

export interface Readings {
  /** Commits this week, as degrees: 32 plus one per commit. Null when there is no churn data. */
  temperature: number | null;
  commits: number | null;
  commitsBaseline: number | null;
  /** Flaky test share, percent. */
  humidity: number | null;
  flaky: number | null;
  failing: number | null;
  testFiles: number | null;
  /** Line coverage, percent. */
  visibility: number | null;
  /** Outdated dependencies, one mph each. */
  wind: number | null;
  daysSinceCommit: number | null;
  /** Incidents open at the time of the report. */
  openIncidents: string[];
  /** Incidents open at any point in the latest week, including ones since resolved. */
  weekIncidents: string[];
}

export interface WeekWeather { week: string; condition: Condition; reasons: string[] }

export interface RegionReport {
  id: string;
  paths: string[];
  condition: Condition;
  level: Level;
  headline: string;
  reasons: string[];
  readings: Readings;
  noReading: SourceName[];
  history: WeekWeather[];
  trend: { direction: "worsening" | "improving" | "steady"; weeks: number; text: string };
  /** How often this region's warnings came true, from calibration. Present only when a track record was given. */
  track?: Partial<Record<"heat" | "fog" | "snow" | "wind", { hit: number; warned: number }>>;
}

export interface Report {
  subject: string;
  asOf: string;
  weeks: string[];
  regions: RegionReport[];
  featured: string;
  counts: { warnings: number; advisories: number; fair: number };
  missing: SourceName[];
  problems: Record<string, string[]>;
  provenance: Manifest["provenance"];
  review: { status: "pending_human_review"; note: string };
  /** The version of the weather rules this report was read with. */
  rulesVersion: string;
}
