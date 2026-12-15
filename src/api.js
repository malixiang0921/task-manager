/* 统一封装对后端 /api 的请求 */
async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
  }
  return data;
}

export function fetchTasks(priority) {
  const q = !priority || priority === '全部' ? '' : `?priority=${encodeURIComponent(priority)}`;
  return request(`/api/tasks${q}`);
}

export function createTask({ title, priority }) {
  return request('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title, priority }),
  });
}

export function updateTask(id, patch) {
  return request(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteTask(id) {
  return request(`/api/tasks/${id}`, { method: 'DELETE' });
}

export function checkHealth() {
  return request('/api/health');
}
