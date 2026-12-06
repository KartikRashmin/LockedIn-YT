const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('video protection CSS does not override YouTube player visibility or pointer-events (#50)', () => {
	const indexJs = fs.readFileSync('src/content/index.js', 'utf8');

	const match = indexJs.match(/function setVideoProtection\(enabled\)\s*\{[\s\S]*?\n\}/);
	assert.ok(match, 'setVideoProtection helper must exist in src/content/index.js');

	const helperBody = match[0];
	assert.doesNotMatch(
		helperBody,
		/visibility\s*:\s*visible\s*!important/i,
		'video protection must not force visibility: visible !important (breaks YouTube #error-screen)'
	);
	assert.doesNotMatch(
		helperBody,
		/opacity\s*:\s*1\s*!important/i,
		'video protection must not force opacity: 1 !important'
	);
	assert.doesNotMatch(
		helperBody,
		/pointer-events\s*:\s*auto\s*!important/i,
		'video protection must not force pointer-events: auto !important over playability error screens'
	);
	assert.match(helperBody, /filter\s*:\s*none\s*!important/i);
});

test('video protection CSS starts empty and is disabled when extensionEnabled is false', () => {
	const indexJs = fs.readFileSync('src/content/index.js', 'utf8');

	assert.match(
		indexJs,
		/videoProtectionStyle\.id\s*=\s*'lockedin-video-protection';\s*\n\s*videoProtectionStyle\.textContent\s*=\s*'';/,
		'videoProtectionStyle should start empty until settings confirm extensionEnabled'
	);
	assert.match(indexJs, /function restoreAllElements\(\)[\s\S]*?setVideoProtection\(false\)/);
	assert.match(indexJs, /if\s*\(!currentSettings\.extensionEnabled\)[\s\S]*?setVideoProtection\(false\)/);
	assert.match(indexJs, /setVideoProtection\(true\)/);
});
