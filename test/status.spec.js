const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const helper = require('node-red-node-test-helper');
const stateNode = require('../lib/state');
const getStateNode = require('../lib/getState');
const setStateNode = require('../lib/setState');

const { formatStatusValue, formatStatusTime } = getStateNode;

describe('node status (#41)', function () {
  this.timeout(10000);

  describe('formatStatusValue', function () {
    it('shows strings, numbers and booleans as they are', function () {
      assert.equal(formatStatusValue('open'), 'open');
      assert.equal(formatStatusValue(21.5), '21.5');
      assert.equal(formatStatusValue(-40), '-40');
      assert.equal(formatStatusValue(true), 'true');
      assert.equal(formatStatusValue(false), 'false');
      assert.equal(formatStatusValue(''), '""');
    });

    it('shows objects, arrays and null as compact JSON', function () {
      assert.equal(formatStatusValue({ a: 1, b: 'x' }), '{"a":1,"b":"x"}');
      assert.equal(formatStatusValue([1, 2]), '[1,2]');
      assert.equal(formatStatusValue(null), 'null');
    });

    it('shortens long values to 25 characters ending in "…"', function () {
      assert.equal(formatStatusValue('x'.repeat(25)), 'x'.repeat(25));
      assert.equal(formatStatusValue('x'.repeat(26)), 'x'.repeat(24) + '…');
      const obj = formatStatusValue({ temperature: 21.5, humidity: 48, battery: 97 });
      assert.equal(obj, '{"temperature":21.5,"hum…');
      assert.equal(Array.from(obj).length, 25);
    });

    it('never cuts a character made of two UTF-16 units in half', function () {
      const text = formatStatusValue('😀'.repeat(30));
      assert.equal(text, '😀'.repeat(24) + '…');
    });
  });

  describe('formatStatusTime', function () {
    // Built from local time parts, so the tests don't depend on the time zone
    const now = new Date(2026, 11, 9, 20, 15, 0).getTime();

    it('shows HH:MM:SS (24 h) for a change today', function () {
      assert.equal(formatStatusTime(new Date(2026, 11, 9, 14, 3, 7).getTime(), now), '14:03:07');
      assert.equal(formatStatusTime(new Date(2026, 11, 9, 0, 0, 0).getTime(), now), '00:00:00');
    });

    it('shows YYYY-MM-DD HH:MM for a change on another day', function () {
      assert.equal(formatStatusTime(new Date(2026, 11, 8, 23, 59, 59).getTime(), now), '2026-12-08 23:59');
      assert.equal(formatStatusTime(new Date(2025, 0, 2, 7, 5, 0).getTime(), now), '2025-01-02 07:05');
    });

    it('is empty without a valid timestamp', function () {
      assert.equal(formatStatusTime(0, now), '');
      assert.equal(formatStatusTime(undefined, now), '');
      assert.equal(formatStatusTime('bogus', now), '');
    });
  });

  describe('on get/set nodes', function () {
    let dir;
    beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'state-test-')); process.chdir(dir); });
    afterEach(async () => { await helper.unload(); fs.rmSync(dir, { recursive: true, force: true }); });

    const tick = () => new Promise(r => setTimeout(r, 25));
    const flow = (getConfig, setConfig) => [
      { id:'s', type:'shared-state', name:'st', dataType:'obj', persist:'on', historyCount:0, saveInterval:'0', wires:[] },
      Object.assign({ id:'g', type:'get-shared-state', state:'s', triggerOnChange:true, showStatus:true, wires:[[]] }, getConfig),
      Object.assign({ id:'w', type:'set-shared-state', state:'s', showStatus:true, wires:[] }, setConfig),
    ];
    const load = async (f) => {
      await helper.load([stateNode, getStateNode, setStateNode], f || flow());
      const s = helper.getNode('s');
      await s.io;
      await tick();
      return s;
    };
    // All node.status() calls of a node, oldest first. The test helper spies
    // on the Node prototype, so this includes calls made in the constructor.
    const statusCalls = (id) => helper._NodePrototype.status.getCalls()
      .filter(c => c.thisValue && c.thisValue.id === id)
      .map(c => c.args[0]);
    const lastStatus = (id) => statusCalls(id).slice(-1)[0];
    const writeStateFile = (content) => {
      fs.mkdirSync(path.join(dir, 'shared-state'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'shared-state', 'st'), JSON.stringify(content));
    };
    // Make every state file write fail while failing.on is true
    const breakWrites = (s) => {
      const failing = { on: true };
      const orig = s.writeAtomic.bind(s);
      s.writeAtomic = async (file, data) => {
        if (failing.on) { throw Object.assign(new Error('EROFS test'), { code: 'EROFS' }); }
        return orig(file, data);
      };
      return failing;
    };
    const today = /^(.*) · (\d\d:\d\d:\d\d)$/;

    it('shows a grey ring "no value" before the state has a value', async function () {
      await load();
      for (const id of ['g', 'w']) {
        assert.deepEqual(lastStatus(id), { fill:'grey', shape:'ring', text:'no value' });
      }
    });

    it('shows value and time of the last change on init', async function () {
      const ts = new Date(2026, 0, 15, 8, 30, 0).getTime();
      writeStateFile({ value: 'open', prev: 'closed', timestamp: ts, history: [] });
      await load();
      for (const id of ['g', 'w']) {
        assert.deepEqual(lastStatus(id), { fill:'green', shape:'dot', text:'open · 2026-01-15 08:30' });
      }
    });

    it('updates value and time on every change', async function () {
      const s = await load();
      await s.update('open');
      await tick();
      let m = lastStatus('g').text.match(today);
      assert.ok(m, lastStatus('g').text);
      assert.equal(m[1], 'open');
      assert.equal(m[2], formatStatusTime(s.timestamp));
      assert.equal(lastStatus('g').fill, 'green');

      helper.getNode('w').receive({ payload: { temperature: 21.5, humidity: 48, battery: 97 } });
      await s.io;
      await tick();
      for (const id of ['g', 'w']) {
        m = lastStatus(id).text.match(today);
        assert.ok(m, lastStatus(id).text);
        assert.equal(m[1], '{"temperature":21.5,"hum…');
      }
    });

    it('shows a red ring "write failed" while writes fail and the value again after recovery', async function () {
      const s = await load();
      const failing = breakWrites(s);
      await s.update('a');
      await tick();
      assert.deepEqual(lastStatus('g'), { fill:'red', shape:'ring', text:'write failed' });

      // The error takes precedence over further changes
      await s.update('b');
      await tick();
      for (const id of ['g', 'w']) {
        assert.deepEqual(lastStatus(id), { fill:'red', shape:'ring', text:'write failed' });
      }

      failing.on = false;
      await s.update('c');
      await tick();
      for (const id of ['g', 'w']) {
        assert.equal(lastStatus(id).fill, 'green');
        assert.equal(lastStatus(id).text.match(today)[1], 'c');
      }
    });

    it('shows "write failed" right away on a node deployed while writes fail', async function () {
      const f = flow();
      const s = await load(f);
      breakWrites(s);
      await s.update('a');
      f[1] = Object.assign({}, f[1], { name: 'redeployed' });
      await helper.setFlows(f, 'nodes');
      await tick();
      assert.notStrictEqual(helper.getNode('s'), undefined);
      assert.strictEqual(helper.getNode('s'), s, 'config node must survive the partial deploy');
      assert.deepEqual(lastStatus('g'), { fill:'red', shape:'ring', text:'write failed' });
    });

    it('never calls node.status when "Show status" is off', async function () {
      const s = await load(flow({ showStatus: false }, { showStatus: false }));
      breakWrites(s);
      await s.update('a');
      await tick();
      assert.equal(s.writeFailed, true);
      assert.deepEqual(statusCalls('g'), []);
      assert.deepEqual(statusCalls('w'), []);
    });

    it('treats nodes without the field (earlier versions) as off', async function () {
      const f = flow();
      delete f[1].showStatus;
      delete f[2].showStatus;
      const s = await load(f);
      assert.equal(helper.getNode('g').showStatus, false);
      assert.equal(helper.getNode('w').showStatus, false);
      breakWrites(s);
      await s.update('a');
      await tick();
      assert.deepEqual(statusCalls('g'), []);
      assert.deepEqual(statusCalls('w'), []);
    });

    it('defaults new nodes to on in the editor', function () {
      for (const file of ['getState.html', 'setState.html']) {
        const html = fs.readFileSync(path.join(__dirname, '..', 'lib', file), 'utf8');
        assert.match(html, /showStatus:\s*\{\s*value:\s*true\s*\}/, file);
        assert.match(html, /id="node-input-showStatus"/, file);
      }
    });

    it('leaves no listeners behind after several partial redeploys', async function () {
      const f = flow();
      const s = await load(f);
      const counts = () => ['init', 'change', 'writeError', 'writeRecovered']
        .map(e => e + ':' + s.listenerCount(e)).join(' ');
      const expected = 'init:2 change:2 writeError:2 writeRecovered:2';
      assert.equal(counts(), expected);
      for (let i = 1; i <= 3; i++) {
        f[1] = Object.assign({}, f[1], { name: 'get ' + i });
        f[2] = Object.assign({}, f[2], { name: 'set ' + i });
        await helper.setFlows(f, 'nodes');
        assert.strictEqual(helper.getNode('s'), s, 'config node must survive the partial deploy');
        assert.equal(counts(), expected, 'after redeploy ' + i);
      }
      // Switching the status off removes the write listeners as well
      f[1] = Object.assign({}, f[1], { showStatus: false });
      f[2] = Object.assign({}, f[2], { showStatus: false });
      await helper.setFlows(f, 'nodes');
      assert.equal(counts(), 'init:2 change:2 writeError:0 writeRecovered:0');
    });
  });
});
