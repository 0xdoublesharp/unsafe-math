const path = require('node:path');

const outputDir = process.env.UNSAFE_MATH_BUILD_DIR || path.resolve(__dirname, '../.unsafe-math');
if (!path.isAbsolute(outputDir)) throw new Error('UNSAFE_MATH_BUILD_DIR must be an absolute path.');

module.exports = { outputDir };
