/**
* The MIT License
* 
* Copyright (c) 2020, Loren West and other contributors
* 
* Permission is hereby granted, free of charge, to any person obtaining a copy
* of this software and associated documentation files (the "Software"), to
* deal in the Software without restriction, including without limitation the
* rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
* sell copies of the Software, and to permit persons to whom the Software is
* furnished to do so, subject to the following conditions:
* 
* The above copyright notice and this permission notice shall be included in
* all copies or substantial portions of the Software.
* 
* THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
* IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
* FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
* AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
* LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
* FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
* IN THE SOFTWARE.
**/

/**
 * Get State
 * Node-Red Node: getState
 * Node-Red Package: get-shared-state
 */

let RED;
const getState = module.exports = function(red) {
  RED = red;
  RED.nodes.registerType("get-shared-state", getStateNode);
}

// Status text helpers (#41)
const STATUS_VALUE_MAX = 25;
const pad2 = (n) => (n < 10 ? '0' : '') + n;

// Value part of the status: strings, numbers and booleans as they are,
// anything else as compact JSON, cut to STATUS_VALUE_MAX characters.
const formatStatusValue = getState.formatStatusValue = function(val) {
  let text;
  if (typeof val === 'string') {
    text = val === '' ? '""' : val;
  } else if (typeof val === 'number' || typeof val === 'boolean') {
    text = String(val);
  } else {
    try { text = JSON.stringify(val); } catch (e) { /* e.g. circular */ }
    if (text === undefined) { text = String(val); }
  }
  // Count code points, so an emoji is never cut in half
  let chars = Array.from(text);
  if (chars.length > STATUS_VALUE_MAX) {
    text = chars.slice(0, STATUS_VALUE_MAX - 1).join('') + '\u2026';
  }
  return text;
}

// Time part of the status: HH:MM:SS for a change today (local time),
// YYYY-MM-DD HH:MM otherwise. Empty if there is no timestamp.
const formatStatusTime = getState.formatStatusTime = function(ts, now) {
  if (!ts) { return ''; }
  let d = new Date(ts);
  if (isNaN(d.getTime())) { return ''; }
  now = new Date(now === undefined ? Date.now() : now);
  let hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  let sameDay = d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) {
    return hm + ':' + pad2(d.getSeconds());
  }
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + hm;
}

// Status text "<value> <unit> · <time>". Only the value is shortened;
// unit and time are always shown in full. Unit and time are optional.
const formatStatusText = getState.formatStatusText = function(val, unit, ts, now) {
  let text = formatStatusValue(val);
  if (unit) { text += ' ' + unit; }
  let time = formatStatusTime(ts, now);
  if (time) { text += ' \u00b7 ' + time; }
  return text;
}

// The Node-RED node for getState
class getStateNode {

  constructor(config) {
    var node = this;
    RED.nodes.createNode(node, config);
    node.config = config;
    // Nodes saved before this option existed have no field: keep showing
    // the status as before (#41). Only an explicit false turns it off.
    node.showStatus = config.showStatus !== false;
    node.sharedState = RED.nodes.getNode(node.config.state);
    if (!node.sharedState) {
      node.error('No shared state for: ' + node.config.state);
      return;
    }

    // Set initial value if shared state is already initialized
    if (node.sharedState.initialized) {
      process.nextTick(function() {
        node.update(true);
      });
    }

    node.onInit = function() { node.update(true); };
    node.onChange = function() { node.update(false); };
    node.sharedState.on('init', node.onInit);
    node.sharedState.on('change', node.onChange);

    if (node.showStatus) {
      node.onWriteError = function() { node.updateStatus(); };
      node.onWriteRecovered = function() { node.updateStatus(); };
      node.sharedState.on('writeError', node.onWriteError);
      node.sharedState.on('writeRecovered', node.onWriteRecovered);
      node.updateStatus();
    }

    // Remove listeners when this node is stopped (deploy/restart).
    // The shared-state config node survives partial deploys, so without
    // this every redeploy leaves a stale listener behind that keeps sending.
    node.on('close', function(removed, done) {
      node.sharedState.removeListener('init', node.onInit);
      node.sharedState.removeListener('change', node.onChange);
      if (node.onWriteError) {
        node.sharedState.removeListener('writeError', node.onWriteError);
        node.sharedState.removeListener('writeRecovered', node.onWriteRecovered);
      }
      if (typeof removed === 'function') { removed(); }
      else if (typeof done === 'function') { done(); }
    });
  }

  // Show value (with unit) and time of the last change, or a write error,
  // on the node (#41). Same green dot as the status of earlier versions.
  // Never touches the status if "Show status" is off.
  updateStatus() {
    let node = this;
    if (!node.showStatus) { return; }
    let state = node.sharedState;
    if (state.writeFailed) {
      node.status({fill:"red", shape:"ring", text:"write failed"});
    } else if (!state.initialized) {
      node.status({fill:"grey", shape:"ring", text:"no value"});
    } else {
      // Unit abbreviation, for numeric states only (as before)
      let unit = state.config && state.config.dataType === 'num' && state.config.unit;
      node.status({fill:"green", shape:"dot", text:formatStatusText(state.value, unit, state.timestamp)});
    }
  }

  update(onInit) {
    let node = this;
    node.updateStatus();
  // @colincoder  Changes to handle more flexibile triggering options
    if (onInit) {
		if (!node.config.triggerOnInit) 
			return;
	} else {
		if (!node.config.triggerOnChange) 
			return;
	}
  // @colincoder  End of changes to handle more flexible triggering options
    node.send({
      topic:node.sharedState.name,
      state: node.sharedState.exposedState(),
	// @colincoder  Make sure that when Objects that a clone is created
      payload:JSON.parse(JSON.stringify(node.sharedState.value)),
    });
  }
}

module.exports.getStateNode = getStateNode;
