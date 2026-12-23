/*!
 * xhs-cloud-save.js — 本地 Storage + 云双写（Playbook §10.1）
 *
 * 云为内测增强，失败不挡玩。单文档存档（一整份 JSON）。
 *
 *   XhsCloudSave.create({
 *     localKey: 'my-tool:save',
 *     collection: 'save',          // 云 collection
 *     Cap: window.XhsCap,          // 可选；需有 storage + call/cloud
 *     debounceMs: 1200,
 *     merge: function (localObj, cloudObj) { return newer; } // 可选
 *   })
 *   api.load() -> Promise<object|null>
 *   api.save(obj) -> Promise<boolean>   // 立刻本地，节流上云
 *   api.flush() -> Promise              // 立刻推云
 */
(function (global) {
  'use strict';

  if (!global || global.XhsCloudSave) return;

  function create(opts) {
    opts = opts || {};
    var localKey = opts.localKey;
    var collection = opts.collection || 'save';
    var debounceMs = opts.debounceMs == null ? 1200 : opts.debounceMs;
    var Cap = opts.Cap || global.XhsCap || null;
    var mergeFn = typeof opts.merge === 'function' ? opts.merge : null;

    var cloudId = null;
    var timer = 0;
    var pending = null;
    var cloudDenied = false;

    function miniTool() {
      var x = global.xhs;
      return (x && x.miniTool) || null;
    }

    function readLocal() {
      var mt = miniTool();
      if (mt && typeof mt.getStorage === 'function') {
        return Promise.resolve(mt.getStorage({ key: localKey })).then(function (res) {
          var raw = res && res.data;
          if (raw == null || raw === '') return null;
          try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
        }).catch(function () { return readLocalFallback(); });
      }
      return Promise.resolve(readLocalFallback());
    }

    function readLocalFallback() {
      try {
        var raw = global.localStorage && global.localStorage.getItem(localKey);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }

    function writeLocal(obj) {
      var str;
      try { str = JSON.stringify(obj); } catch (e) { return Promise.resolve(false); }
      var mt = miniTool();
      if (mt && typeof mt.setStorage === 'function') {
        return Promise.resolve(mt.setStorage({ key: localKey, data: str })).then(function () {
          try { if (global.localStorage) global.localStorage.setItem(localKey, str); } catch (e2) {}
          return true;
        }).catch(function () {
          try {
            if (global.localStorage) { global.localStorage.setItem(localKey, str); return true; }
          } catch (e3) {}
          return false;
        });
      }
      try {
        if (global.localStorage) { global.localStorage.setItem(localKey, str); return Promise.resolve(true); }
      } catch (e4) {}
      return Promise.resolve(false);
    }

    function cloudReady() {
      if (cloudDenied) return Promise.resolve(false);
      if (Cap && Cap.ready) return Cap.ready('cloud');
      var mt = miniTool();
      return Promise.resolve(!!(mt && typeof mt.queryCloudStorage === 'function'));
    }

    function callCloud(name, payload) {
      if (Cap && typeof Cap.call === 'function') return Cap.call(name, payload);
      var mt = miniTool();
      if (!mt || typeof mt[name] !== 'function') {
        return Promise.reject({ errMsg: name + ':missing' });
      }
      return Promise.resolve(mt[name](payload));
    }

    function markDenied(err) {
      var code = err && err.errCode != null ? Number(err.errCode) : NaN;
      if (code === 1006 || code === 1005 || code === 10003) cloudDenied = true;
    }

    function pullCloud() {
      return cloudReady().then(function (ok) {
        if (!ok) return null;
        return callCloud('queryCloudStorage', { collection: collection, limit: 5 }).then(function (res) {
          var items = (res && res.items) || [];
          if (!items.length) return null;
          cloudId = items[0].id || cloudId;
          return items[0].content || null;
        }).catch(function (err) {
          markDenied(err);
          return null;
        });
      });
    }

    function pushCloud(obj) {
      return cloudReady().then(function (ok) {
        if (!ok || !obj) return false;
        var content = obj;
        if (cloudId) {
          return callCloud('updateCloudStorage', {
            collection: collection,
            items: [{ id: cloudId, content: content }]
          }).then(function () { return true; }).catch(function (err) {
            markDenied(err);
            return false;
          });
        }
        return callCloud('addCloudStorage', {
          collection: collection,
          items: [{ content: content }]
        }).then(function (res) {
          var data = (res && res.data) || [];
          if (data[0] && data[0].id) cloudId = data[0].id;
          return true;
        }).catch(function (err) {
          markDenied(err);
          return false;
        });
      });
    }

    function load() {
      return readLocal().then(function (localObj) {
        return pullCloud().then(function (cloudObj) {
          if (!cloudObj) return localObj;
          if (!localObj) {
            return writeLocal(cloudObj).then(function () { return cloudObj; });
          }
          var merged = mergeFn ? mergeFn(localObj, cloudObj) : (
            (Number(cloudObj.updatedAt) || 0) > (Number(localObj.updatedAt) || 0) ? cloudObj : localObj
          );
          if (merged !== localObj) {
            return writeLocal(merged).then(function () { return merged; });
          }
          return localObj;
        });
      });
    }

    function flush() {
      if (timer) { clearTimeout(timer); timer = 0; }
      var obj = pending;
      pending = null;
      if (!obj) return Promise.resolve(false);
      return pushCloud(obj);
    }

    function save(obj) {
      if (!obj || typeof obj !== 'object') return Promise.resolve(false);
      if (obj.updatedAt == null) obj.updatedAt = Date.now();
      pending = obj;
      return writeLocal(obj).then(function (ok) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
          timer = 0;
          flush();
        }, debounceMs);
        return ok;
      });
    }

    return {
      load: load,
      save: save,
      flush: flush,
      isCloudDenied: function () { return cloudDenied; }
    };
  }

  global.XhsCloudSave = { create: create };
})(typeof window !== 'undefined' ? window : this);
