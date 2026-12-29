-- 文章增加「搜索引擎隐藏」标记：开启后前台不展示、不进 sitemap、不推送给百度，仅后台仍可见可编辑
ALTER TABLE "BlogPost" ADD COLUMN "noindex" BOOLEAN NOT NULL DEFAULT false;
