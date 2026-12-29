import { prisma } from '../db.js';
import { readTags } from '../utils/blogContent.js';

/**
 * 找出与当前文章相关的已发布文章（排除自身与隐藏文章）：
 * 同分类优先 → 同标签补足 → 最新发布补足，最多 limit 篇。
 * 返回完整文章记录（含 category），由调用方决定输出字段。
 */
export async function findRelatedPosts(post, limit = 3) {
  if (!post || !Number.isInteger(post.id)) return [];
  const orderBy = [{ publishedAt: 'desc' }, { id: 'desc' }];
  const picked = [];
  const pickedIds = new Set([post.id]);

  const baseWhere = () => ({
    status: 'published',
    noindex: false,
    id: { notIn: [...pickedIds] }
  });
  const remaining = () => Math.max(0, limit - picked.length);
  const addRows = (rows) => {
    for (const row of rows) {
      if (picked.length >= limit) break;
      if (pickedIds.has(row.id)) continue;
      pickedIds.add(row.id);
      picked.push(row);
    }
  };

  // 1) 同分类
  if (post.categoryId && remaining() > 0) {
    addRows(
      await prisma.blogPost.findMany({
        where: { ...baseWhere(), categoryId: post.categoryId },
        orderBy,
        take: remaining(),
        include: { category: true }
      })
    );
  }

  // 2) 同标签（精确词项命中，消除 Java 误命中 JavaScript）
  const tags = readTags(post.tags)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 8);
  if (remaining() > 0 && tags.length > 0) {
    const tagSet = new Set(tags.map((t) => t.toLowerCase()));
    const candidates = await prisma.blogPost.findMany({
      where: { ...baseWhere(), OR: tags.map((t) => ({ tags: { contains: t } })) },
      orderBy,
      take: Math.max(remaining() * 10, 30),
      include: { category: true }
    });
    const exactMatched = candidates.filter((row) =>
      readTags(row.tags).some((t) => tagSet.has(t.toLowerCase()))
    );
    addRows(exactMatched);
  }

  // 3) 最新发布补足
  if (remaining() > 0) {
    addRows(
      await prisma.blogPost.findMany({
        where: baseWhere(),
        orderBy,
        take: remaining(),
        include: { category: true }
      })
    );
  }

  return picked;
}
