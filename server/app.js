import express from 'express';
import { createClient } from '@supabase/supabase-js';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/* ---------- 读取 .env（本地开发用；线上走平台环境变量） ---------- */
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
    }
  }
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const PRIORITIES = ['高', '中', '低'];
const TABLE = 'tasks';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('[启动失败] 缺少 SUPABASE_URL 或 SUPABASE_ANON_KEY，请检查 .env 或平台环境变量');
}

/* ---------- Supabase 客户端（REST API） ---------- */
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const SELECT_FIELDS = 'id,title,priority,completed,created_at';

const app = express();
app.use(express.json());

/* ---------- 健康检查 ---------- */
app.get('/api/health', async (_req, res) => {
  const { error } = await supabase.from(TABLE).select('id').limit(1);
  if (error) return res.status(503).json({ ok: false, error: error.message });
  res.json({ ok: true, supabase: SUPABASE_URL, table: TABLE });
});

/* ---------- 任务列表（创建时间倒序，可按优先级筛选） ---------- */
app.get('/api/tasks', async (req, res) => {
  const { priority } = req.query;
  let query = supabase.from(TABLE).select(SELECT_FIELDS).order('created_at', { ascending: false });

  if (priority && priority !== '全部') {
    if (!PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: '优先级只能是 全部/高/中/低' });
    }
    query = query.eq('priority', priority);
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data ?? []);
});

/* ---------- 新增任务 ---------- */
app.post('/api/tasks', async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const priority = req.body?.priority ?? '中';

  if (!title) return res.status(400).json({ error: '任务标题不能为空' });
  if (title.length > 200) return res.status(400).json({ error: '任务标题不能超过 200 字' });
  if (!PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: '优先级只能是 高/中/低' });
  }

  const { data, error } = await supabase
    .from(TABLE)
    .insert({ title, priority, completed: false })
    .select(SELECT_FIELDS)
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

/* ---------- 更新任务（切换完成状态 / 改标题 / 改优先级） ---------- */
app.patch('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '任务 id 不合法' });

  const patch = {};
  if (typeof req.body?.completed === 'boolean') patch.completed = req.body.completed;
  if (typeof req.body?.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim();
  if (req.body?.priority) {
    if (!PRIORITIES.includes(req.body.priority)) {
      return res.status(400).json({ error: '优先级只能是 高/中/低' });
    }
    patch.priority = req.body.priority;
  }
  if (Object.keys(patch).length === 0) return res.status(400).json({ error: '没有可更新的字段' });

  const { data, error } = await supabase
    .from(TABLE)
    .update(patch)
    .eq('id', id)
    .select(SELECT_FIELDS)
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: '任务不存在' });
  res.json(data);
});

/* ---------- 删除任务 ---------- */
app.delete('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '任务 id 不合法' });

  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq('id', id)
    .select('id,title')
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: '任务不存在' });
  res.json({ ok: true, deleted: data });
});

/* ---------- 本地运行时托管 Vite 构建产物（dist） ---------- */
const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

export default app;
