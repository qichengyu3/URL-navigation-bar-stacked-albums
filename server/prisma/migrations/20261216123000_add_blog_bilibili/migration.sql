-- 文章增加 B 站视频预览信息：后台可填视频链接，文章页右上角显示预览卡片
ALTER TABLE "BlogPost" ADD COLUMN "bilibiliUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BlogPost" ADD COLUMN "bilibiliBvid" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BlogPost" ADD COLUMN "bilibiliTitle" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BlogPost" ADD COLUMN "bilibiliCover" TEXT NOT NULL DEFAULT '';
