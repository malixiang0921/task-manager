import app from './app.js';

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(`[智能任务管理系统] 已启动 → http://localhost:${PORT}`);
  console.log(`[数据来源] ${process.env.SUPABASE_URL} / 表 tasks`);
});
