/** Written by the pipeline's build stage; changes whenever the reference data is rebuilt. */
const file = require('../../../assets/data/reference-version.json') as { version: string };

export const REFERENCE_VERSION = file.version;
export const referenceDbName = `reference-${REFERENCE_VERSION}.db`;
