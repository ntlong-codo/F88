/* Hàng đợi thay đổi khi mất mạng (dùng cho trang danh sách). */
(function () {
  var QUEUE_KEY = 'f88_offline_queue_v1';

  function readQueue() {
    try {
      var parsed = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function writeQueue(items) {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    } catch (error) {
      console.warn('Không ghi được hàng đợi offline.', error);
    }
    updateBadge();
  }

  function isNetworkError(error) {
    if (!error) return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    return /Failed to fetch|NetworkError|Load failed|ERR_|net::|timeout|mất kết nối|mất mạng/i.test(String(error.message || error));
  }

  function updateBadge() {
    var badge = document.getElementById('offlineQueueBadge');
    if (!badge) return;
    var pending = readQueue().length;
    if (pending > 0) {
      badge.textContent = '⏳ ' + pending + ' thay đổi chờ đồng bộ';
      badge.classList.remove('d-none');
    } else {
      badge.textContent = '';
      badge.classList.add('d-none');
    }
  }

  function enqueue(entry) {
    var queue = readQueue();
    queue.push(Object.assign({
      id: 'q' + Date.now() + '_' + Math.random().toString(16).slice(2, 8),
      createdAt: Date.now()
    }, entry || {}));
    writeQueue(queue);
    return queue.length;
  }

  function count() {
    return readQueue().length;
  }

  var flushing = false;

  async function flush() {
    if (flushing) return 0;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      updateBadge();
      return 0;
    }
    flushing = true;
    var sent = 0;
    try {
      var queue = readQueue();
      while (queue.length) {
        var entry = queue[0];
        try {
          var result;
          if (entry.kind === 'check') {
            if (entry.updatePayload) {
              result = await window.F88_API.post('updateCustomer', entry.updatePayload);
              if (result && result.success === false) throw new Error(result.message || 'Server từ chối cập nhật.');
            }
            result = await window.F88_API.post('recordCheckMonth', entry.checkPayload);
          } else {
            result = await window.F88_API.post(entry.action || 'updateCustomer', entry.payload);
          }
          if (result && result.success === false) {
            throw new Error(result.message || 'Server từ chối thay đổi.');
          }
        } catch (error) {
          if (isNetworkError(error)) {
            console.warn('Đồng bộ offline tạm dừng, sẽ thử lại sau.', error);
            break;
          }
          console.error('Bỏ thay đổi lỗi khỏi hàng đợi:', entry, error);
          if (typeof window.showToast === 'function') {
            window.showToast('Một thay đổi lưu tạm bị từ chối và đã bỏ: ' + (error.message || 'không rõ lý do'), 'danger');
          }
        }
        queue.shift();
        writeQueue(queue);
        sent += 1;
      }
    } finally {
      flushing = false;
    }
    updateBadge();
    if (sent && typeof window.showToast === 'function') {
      window.showToast('Đã đồng bộ ' + sent + ' thay đổi lưu tạm.', 'success');
    }
    if (sent && typeof window.refreshAfterOfflineFlush === 'function') {
      window.refreshAfterOfflineFlush();
    }
    return sent;
  }

  window.addEventListener('online', function () {
    setTimeout(function () { flush(); }, 500);
  });
  window.addEventListener('DOMContentLoaded', updateBadge);

  window.F88Offline = {
    enqueue: enqueue,
    flush: flush,
    count: count,
    isNetworkError: isNetworkError,
    updateBadge: updateBadge
  };
})();