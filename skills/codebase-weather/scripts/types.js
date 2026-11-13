// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/
/** The eight conditions, from fair to foul. */
export const CONDITIONS = ["sunny", "partly", "wind", "snow", "fog", "heat", "rain", "storm"];
/** Severity for ordering and trends: higher is worse. */
export const SEVERITY = {
    sunny: 0, partly: 1, wind: 2, snow: 3, fog: 4, heat: 5, rain: 6, storm: 7,
};
export const CONDITION_NAME = {
    sunny: "Sunny", partly: "Partly cloudy", wind: "Windy", snow: "Snow",
    fog: "Fog", heat: "Heat wave", rain: "Rain", storm: "Thunderstorm",
};
export const CONDITION_MEANS = {
    sunny: "Green builds, well covered",
    partly: "A few flaky tests",
    wind: "Outdated dependencies",
    snow: "Frozen: no commits in 90 days",
    fog: "Low test coverage",
    heat: "Churn spike",
    rain: "Failing tests",
    storm: "Open incident",
};
export const LEVEL = {
    storm: "warning", rain: "warning", heat: "warning",
    fog: "advisory", wind: "advisory", snow: "advisory",
    partly: "fair", sunny: "fair",
};
export const SOURCES = ["regions", "churn", "tests", "coverage", "incidents", "dependencies"];
