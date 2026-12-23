import pkg from "../../package.json" with { type: "json" };

export const HTML360_NAME = pkg.name;
export const HTML360_DESCRIPTION = pkg.description;
export const HTML360_VERSION = pkg.version;
export const HTML360_SIGNATURE = `${pkg.name}@${pkg.version}`;

export const API_PREFIX = "/__html360__";