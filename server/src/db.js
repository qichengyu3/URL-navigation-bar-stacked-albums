import { PrismaClient } from '@prisma/client';

/**
 * 全局共享的 PrismaClient。
 * 之前每个路由/服务文件各自 new PrismaClient()（共 12 个实例），会创建多套连接，
 * 在 SQLite 下加剧写锁竞争并多占内存；统一复用同一个实例即可。
 */
export const prisma = new PrismaClient();
export default prisma;
