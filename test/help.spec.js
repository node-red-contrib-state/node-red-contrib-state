const assert = require('assert');
const path = require('path');
const { EventEmitter } = require('events');
const registry = require('@node-red/registry');
const { i18n, log } = require('@node-red/util');

// Loads this package through the real @node-red/registry (public API: init,
// load, getNodeConfig) and checks which help text the editor would receive
// for a given language. The runtime object passed to init() is a minimal
// stand-in for what node-red itself passes.
describe('editor help texts', function () {
  this.timeout(10000);

  const root = path.join(__dirname, '..');
  const quiet = Object.assign({}, log, { info() {}, debug() {}, trace() {} });

  before(async function () {
    await i18n.init({});
    const settings = {
      nodesDir: root,
      version: require('node-red/package.json').version,
      available: () => false,
      get: () => undefined
    };
    registry.init({ settings, log: quiet, i18n, events: new EventEmitter(), nodes: {} });
    await registry.load();
  });

  after(function () {
    registry.clear();
  });

  const help = (type, lang) => {
    const config = registry.getNodeConfig('node-red-contrib-state/' + type, lang);
    assert.ok(config, 'no config for ' + type);
    return config;
  };

  const expected = {
    'shared-state': { de: 'Gemeinsamer Zustand', en: 'Persistent State' },
    'get-shared-state': { de: 'Gemeinsamen Zustand abfragen', en: 'Get Shared State' },
    'set-shared-state': { de: 'Gemeinsamen Zustand setzen', en: 'Set Shared State' }
  };

  Object.keys(expected).forEach(type => {
    const { de, en } = expected[type];
    const heading = (text) => new RegExp('<h4>' + text + '</h4>');

    it(type + ': German help for "de"', function () {
      const html = help(type, 'de');
      assert.match(html, heading(de));
      assert.doesNotMatch(html, heading(en));
    });

    it(type + ': German help for "de-DE" (falls back to locales/de)', function () {
      const html = help(type, 'de-DE');
      assert.match(html, heading(de));
      assert.doesNotMatch(html, heading(en));
    });

    it(type + ': English help for "en-US"', function () {
      const html = help(type, 'en-US');
      assert.match(html, heading(en));
      assert.doesNotMatch(html, heading(de));
    });

    it(type + ': English help for a language without translation ("fr")', function () {
      const html = help(type, 'fr');
      assert.match(html, heading(en));
      assert.doesNotMatch(html, heading(de));
    });
  });
});
