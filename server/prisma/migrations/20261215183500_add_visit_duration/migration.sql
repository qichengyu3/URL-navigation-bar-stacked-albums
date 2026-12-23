-- 访问日志补充停留时长（毫秒）：前端按页面可见时间累计后回传，0 表示尚未回传
ALTER TABLE "VisitLog" ADD COLUMN "durationMs" INTEGER NOT NULL DEFAULT 0;
