#!/usr/bin/env node
/**
 * Configures release signing for the prebuilt Android project.
 *
 * Run after `expo prebuild` and before `gradlew assembleRelease`.
 *
 * Required env (GitHub Actions secrets):
 *   ANDROID_KEYSTORE_BASE64   base64 of the .keystore file
 *   ANDROID_KEYSTORE_PASSWORD store password
 *   ANDROID_KEY_ALIAS         key alias
 *   ANDROID_KEY_PASSWORD      key password (defaults to store password)
 *
 * When ANDROID_KEYSTORE_BASE64 is absent the script is a no-op, leaving the
 * template's default debug signing in place so local builds still work.
 */
const fs = require('fs');
const path = require('path');

const appDir = path.resolve(__dirname, '..');
const androidDir = path.join(appDir, 'android');
const keystorePath = path.join(androidDir, 'app', 'alms-release.keystore');
const gradlePropertiesPath = path.join(androidDir, 'gradle.properties');
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');

const BEGIN = '// >>> ALMS_RELEASE_SIGNING >>>';
const END = '// <<< ALMS_RELEASE_SIGNING <<<';

function fail(message) {
  console.error(`[alms-signing] ${message}`);
  process.exit(1);
}

const base64 = (process.env.ANDROID_KEYSTORE_BASE64 || '').trim();

if (!base64) {
  console.log('[alms-signing] No ANDROID_KEYSTORE_BASE64 provided - keeping default debug signing.');
  process.exit(0);
}

const storePassword = process.env.ANDROID_KEYSTORE_PASSWORD || '';
const keyAlias = process.env.ANDROID_KEY_ALIAS || 'alms';
const keyPassword = process.env.ANDROID_KEY_PASSWORD || storePassword;

if (!storePassword) fail('ANDROID_KEYSTORE_PASSWORD is empty.');
if (!keyAlias) fail('ANDROID_KEY_ALIAS is empty.');

for (const required of [appGradlePath, gradlePropertiesPath]) {
  if (!fs.existsSync(required)) {
    fail(`Missing ${required}. Run "expo prebuild --platform android" first.`);
  }
}

const keystore = Buffer.from(base64, 'base64');
if (keystore.length < 100) fail('Decoded keystore looks empty.');
fs.writeFileSync(keystorePath, keystore);
console.log(`[alms-signing] Wrote keystore (${keystore.length} bytes) to ${keystorePath}`);

// Keep the credentials out of build.gradle and inside gradle.properties.
const properties = fs
  .readFileSync(gradlePropertiesPath, 'utf8')
  .split(/\r?\n/)
  .filter((line) => !/^ALMS_UPLOAD_/.test(line))
  .join('\n')
  .replace(/\s+$/, '');

fs.writeFileSync(
  gradlePropertiesPath,
  [
    properties,
    '',
    '# Alms release signing - injected by scripts/setup-release-signing.js',
    `ALMS_UPLOAD_STORE_PASSWORD=${storePassword}`,
    `ALMS_UPLOAD_KEY_ALIAS=${keyAlias}`,
    `ALMS_UPLOAD_KEY_PASSWORD=${keyPassword}`,
    '',
  ].join('\n'),
);
console.log('[alms-signing] Wrote ALMS_UPLOAD_* entries to gradle.properties');

let gradle = fs.readFileSync(appGradlePath, 'utf8');

if (!gradle.includes(BEGIN)) {
  gradle += [
    '',
    BEGIN,
    '// Reads signing material injected at build time; falls back silently when absent.',
    'def almsReleaseKeystore = new File(projectDir, "alms-release.keystore")',
    'if (almsReleaseKeystore.exists()) {',
    '    android {',
    '        signingConfigs {',
    '            release {',
    '                storeFile almsReleaseKeystore',
    "                storePassword findProperty('ALMS_UPLOAD_STORE_PASSWORD')",
    "                keyAlias findProperty('ALMS_UPLOAD_KEY_ALIAS')",
    "                keyPassword findProperty('ALMS_UPLOAD_KEY_PASSWORD')",
    '            }',
    '        }',
    '        buildTypes {',
    '            release {',
    '                signingConfig signingConfigs.release',
    '            }',
    '        }',
    '    }',
    '    println "ALMS: release signing enabled"',
    '}',
    END,
    '',
  ].join('\n');

  fs.writeFileSync(appGradlePath, gradle);
  console.log('[alms-signing] Patched android/app/build.gradle');
} else {
  console.log('[alms-signing] build.gradle already patched');
}
