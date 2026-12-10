// Platform-independent checks runnable with `node --test`.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

test('metadata.json targets GNOME 46 with the provisional UUID', () => {
    const m = JSON.parse(read('metadata.json'));
    assert.equal(m.uuid, 'snowscape@pushkar1510.github.io');
    assert.deepEqual(m['shell-version'], ['46']);
    assert.equal(m['settings-schema'], 'org.gnome.shell.extensions.snowscape');
});

test('schema id and filename match metadata settings-schema', () => {
    const id = JSON.parse(read('metadata.json'))['settings-schema'];
    const xml = read(`schemas/${id}.gschema.xml`);
    assert.match(xml, new RegExp(`id="${id}"`));
    assert.match(xml, /path="\/org\/gnome\/shell\/extensions\/snowscape\/"/);
});

test('extension.js exports enable and disable on a default Extension subclass', () => {
    const src = read('extension.js');
    assert.match(src, /export default class \w+ extends Extension/);
    assert.match(src, /\benable\(\)\s*{/);
    assert.match(src, /\bdisable\(\)\s*{/);
});

test('prefs.js does not import Shell-process modules', () => {
    const src = read('prefs.js');
    assert.doesNotMatch(src, /gi:\/\/(St|Clutter|Meta|Shell)\b|resource:\/\/\/org\/gnome\/shell\/ui/);
});

function jsFiles(dir) {
    if (!existsSync(dir)) return [];
    return readdirSync(dir).flatMap(n => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? jsFiles(p) : p.endsWith('.js') ? [p] : [];
    });
}

test('src/core and src/utils contain no GNOME imports', () => {
    for (const f of [...jsFiles(join(root, 'src/core')), ...jsFiles(join(root, 'src/utils'))])
        assert.doesNotMatch(readFileSync(f, 'utf8'), /from\s+['"](gi|resource):\/\//, f);
});
