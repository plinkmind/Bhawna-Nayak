/*
 * Upload in batches. Shared by the field app (browser) and the tests (Node).
 *
 * A camp without signal can collect dozens of screenings, each with about 300 KB of audio.
 * Sending them all in one request goes over the server's size limit, so they go in
 * small batches. If the server still says a batch is too large (HTTP 413), the batch
 * is split in two and retried. Each batch that arrives can be saved straight away,
 * so a dropped connection halfway through loses nothing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMBatch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_ITEMS = 20;                  // screenings per request
  var MAX_BYTES = 8 * 1024 * 1024;     // well under the server's 25 MB limit

  function sizeOf(item) { return JSON.stringify(item).length; }

  /** Split items into batches of at most maxItems and about maxBytes, keeping their order. */
  function plan(items, opts) {
    opts = opts || {};
    var maxItems = opts.maxItems || MAX_ITEMS, maxBytes = opts.maxBytes || MAX_BYTES, size = opts.sizeOf || sizeOf;
    var batches = [], cur = [], bytes = 0;
    for (var i = 0; i < items.length; i++) {
      var b = size(items[i]);
      if (cur.length && (cur.length >= maxItems || bytes + b > maxBytes)) { batches.push(cur); cur = []; bytes = 0; }
      cur.push(items[i]); bytes += b;
    }
    if (cur.length) batches.push(cur);
    return batches;
  }

  /**
   * Upload all items, batch by batch, one after another.
   *   send(batch, isLast) -> Promise of the server's sync answer
   *     ({ accepted, rejected, referrals, registry, hospitals }).
   *     It should reject with an Error whose .status is the HTTP status.
   *   opts.onProgress(sentSoFar, total, batchSize)   before each request
   *   opts.onBatch(answer, batch) -> Promise          after each successful request (save progress here)
   * Resolves with { accepted, rejected, referrals, last } where last is the answer to the
   * final request (it carries the worker list). On any other error it rejects with that
   * error, and error.partial holds what was uploaded before it.
   */
  function uploadAll(items, send, opts) {
    opts = opts || {};
    var queue = plan(items, opts), total = items.length;
    var out = { accepted: [], rejected: [], referrals: [], last: null };
    var sent = 0;
    if (!queue.length) queue = [[]]; // nothing to upload: still ask for the worker list

    function step() {
      if (!queue.length) return Promise.resolve(out);
      var batch = queue.shift(), isLast = !queue.length;
      if (opts.onProgress && batch.length) opts.onProgress(sent, total, batch.length);
      return Promise.resolve().then(function () { return send(batch, isLast); }).then(function (res) {
        res = res || {};
        Array.prototype.push.apply(out.accepted, res.accepted || []);
        Array.prototype.push.apply(out.rejected, res.rejected || []);
        Array.prototype.push.apply(out.referrals, res.referrals || []);
        sent += batch.length;
        if (isLast) out.last = res;
        return Promise.resolve(opts.onBatch ? opts.onBatch(res, batch) : null).then(step);
      }, function (err) {
        if (err && err.status === 413) {
          if (batch.length > 1) {
            var half = Math.ceil(batch.length / 2);
            queue.unshift(batch.slice(0, half), batch.slice(half));
          } else {
            // One screening on its own is too large: report it and carry on with the rest.
            if (batch.length) out.rejected.push({ clientId: batch[0].clientId, error: err.message });
            sent += batch.length;
            if (isLast) queue.push([]); // still fetch the worker list
          }
          return step();
        }
        if (err) err.partial = out;
        throw err;
      });
    }
    return step();
  }

  return { MAX_ITEMS: MAX_ITEMS, MAX_BYTES: MAX_BYTES, plan: plan, uploadAll: uploadAll, sizeOf: sizeOf };
});
