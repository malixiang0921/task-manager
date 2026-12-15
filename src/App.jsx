import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchTasks, createTask, updateTask, deleteTask } from './api.js';

const PRIORITIES = ['高', '中', '低'];
const FILTERS = ['全部', ...PRIORITIES];

const PRIORITY_CLASS = { 高: 'high', 中: 'mid', 低: 'low' };

function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------------- 单条任务 ---------------- */
function TaskItem({ task, onToggle, onDelete, busy }) {
  const done = task.completed;
  return (
    <li className={`task ${PRIORITY_CLASS[task.priority] || ''} ${done ? 'is-done' : ''}`}>
      <button
        type="button"
        className={`toggle ${done ? 'on' : ''}`}
        onClick={() => onToggle(task)}
        disabled={busy}
        aria-label={done ? '标记为未完成' : '标记为已完成'}
        title={done ? '标记为未完成' : '标记为已完成'}
      >
        ✓
      </button>

      <div className="task-body">
        <p className="task-title">{task.title}</p>
        <div className="task-meta">
          <span className={`tag ${PRIORITY_CLASS[task.priority] || 'mid'}`}>{task.priority}优先</span>
          <span className={`state ${done ? 'done' : ''}`}>{done ? '已完成' : '未完成'}</span>
          <span className="time">{formatTime(task.created_at)}</span>
        </div>
      </div>

      <button type="button" className="btn-delete" onClick={() => onDelete(task)} disabled={busy}>
        删除
      </button>
    </li>
  );
}

/* ---------------- 主应用 ---------------- */
export default function App() {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('全部');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('中');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const inputRef = useRef(null);

  const showToast = useCallback((message, type = 'ok') => {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const load = useCallback(
    async (targetFilter = filter) => {
      try {
        setError('');
        const data = await fetchTasks(targetFilter);
        setTasks(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err.message);
        setTasks([]);
      } finally {
        setLoading(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const handleAdd = async (e) => {
    e.preventDefault();
    const value = title.trim();
    if (!value) {
      showToast('请先输入任务内容', 'error');
      inputRef.current?.focus();
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await createTask({ title: value, priority });
      setTitle('');
      await load(filter);
      showToast('任务已添加');
      inputRef.current?.focus();
    } catch (err) {
      showToast(`添加失败：${err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (task) => {
    if (busyId) return;
    setBusyId(task.id);
    try {
      await updateTask(task.id, { completed: !task.completed });
      await load(filter);
    } catch (err) {
      showToast(`更新失败：${err.message}`, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (task) => {
    if (busyId) return;
    setBusyId(task.id);
    try {
      await deleteTask(task.id);
      await load(filter);
      showToast('任务已删除');
    } catch (err) {
      showToast(`删除失败：${err.message}`, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const done = tasks.filter((t) => t.completed).length;
    return { total: tasks.length, done, todo: tasks.length - done };
  }, [tasks]);

  return (
    <div className="page">
      <div className="container">
        <header className="hero">
          <h1>智能任务管理系统</h1>
          <p>记录待办、标注优先级，数据实时同步至 Supabase 云端数据库</p>
        </header>

        <main className="panel">
          <form className="add-form" onSubmit={handleAdd}>
            <input
              ref={inputRef}
              type="text"
              maxLength={200}
              placeholder="输入任务内容，例如：完成高数第三章习题"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
            />
            <select value={priority} onChange={(e) => setPriority(e.target.value)} disabled={submitting}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}优先级
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? '添加中…' : '添加任务'}
            </button>
          </form>

          <div className="filter-bar">
            <span className="filter-label">优先级</span>
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                className={`chip ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>

          {error && (
            <div className="alert">
              连接数据库失败：{error}
              <button type="button" onClick={() => load(filter)}>
                重试
              </button>
            </div>
          )}

          {loading ? (
            <p className="placeholder">加载中…</p>
          ) : tasks.length === 0 ? (
            <div className="placeholder">
              <span className="emoji">📝</span>
              {filter === '全部' ? (
                <>
                  还没有任务，先在上方添加第一条
                  <small>任务会按创建时间倒序排列</small>
                </>
              ) : (
                <>
                  没有「{filter}」优先级的任务
                  <small>换个筛选条件看看</small>
                </>
              )}
            </div>
          ) : (
            <ul className="task-list">
              {tasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  busy={busyId === task.id}
                  onToggle={handleToggle}
                  onDelete={handleDelete}
                />
              ))}
            </ul>
          )}

          <footer className="stats">
            <span>
              共 <b>{stats.total}</b> 条 · 待完成 <b>{stats.todo}</b> 条 · 已完成 <b>{stats.done}</b> 条
            </span>
            <span className={error ? 'sync bad' : 'sync'}>{error ? '连接异常' : '已连接 Supabase'}</span>
          </footer>
        </main>
      </div>

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  );
}
