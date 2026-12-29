import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/password.js';

const prisma = new PrismaClient();

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';

async function main() {
  const existing = await prisma.user.findUnique({ where: { username: ADMIN_USERNAME } });

  let admin;

  if (existing) {
    // 已存在则不覆盖密码，避免重复 seed 把用户自己改过的密码重置回默认值
    admin = existing;
    console.log(`Admin user already exists: ${admin.username} (password unchanged)`);
  } else {
    // 默认管理员 admin / admin123（可用环境变量覆盖）；部署后请尽快修改密码
    const initialPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const hashed = await hashPassword(initialPassword);

    admin = await prisma.user.create({
      data: { username: ADMIN_USERNAME, password: hashed }
    });

    console.log('Admin user created:', admin.username);
    console.log(`Initial password: ${initialPassword}`);
    if (!process.env.ADMIN_PASSWORD) {
      console.log('（默认密码 admin123，请立即登录并修改为你自己的密码）');
    }
  }

  const categories = [
    { name: '社交媒体', slug: 'social', sortOrder: 1 },
    { name: '新闻资讯', slug: 'news', sortOrder: 2 },
    { name: '视频娱乐', slug: 'video', sortOrder: 3 },
    { name: '开发工具', slug: 'dev', sortOrder: 4 },
    { name: '设计资源', slug: 'design', sortOrder: 5 },
    { name: '办公协作', slug: 'work', sortOrder: 6 }
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat
    });
  }

  console.log('Categories created');

  const social = await prisma.category.findUnique({ where: { slug: 'social' } });
  const news = await prisma.category.findUnique({ where: { slug: 'news' } });
  const video = await prisma.category.findUnique({ where: { slug: 'video' } });
  const dev = await prisma.category.findUnique({ where: { slug: 'dev' } });
  const design = await prisma.category.findUnique({ where: { slug: 'design' } });
  const work = await prisma.category.findUnique({ where: { slug: 'work' } });

  const sites = [
    {
      title: '微博',
      url: 'https://weibo.com',
      description: '中国领先的社交媒体平台',
      categoryId: social.id,
      icon: 'https://weibo.com/favicon.ico'
    },
    {
      title: '微信',
      url: 'https://wx.qq.com',
      description: '腾讯微信官方网站',
      categoryId: social.id,
      icon: 'https://res.wx.qq.com/a/wx_fed/assets/res/NTI4MWU5.ico'
    },
    {
      title: 'Twitter',
      url: 'https://twitter.com',
      description: '追踪最新动态，分享你的想法',
      categoryId: social.id,
      icon: 'https://abs.twimg.com/favicons/twitter.ico'
    },
    {
      title: '知乎',
      url: 'https://www.zhihu.com',
      description: '有问题，上知乎',
      categoryId: social.id,
      icon: 'https://static.zhihu.com/heifetz/favicon.ico'
    },
    {
      title: '今日头条',
      url: 'https://www.toutiao.com',
      description: '你关心的，才是头条',
      categoryId: news.id,
      icon: 'https://s3.pstatp.com/toutiao/resource/toutiao_h5/favicon.ico'
    },
    {
      title: '腾讯新闻',
      url: 'https://news.qq.com',
      description: '实时新闻资讯',
      categoryId: news.id,
      icon: 'https://mat1.gtimg.com/www/icon/favicon.ico'
    },
    {
      title: 'B站',
      url: 'https://www.bilibili.com',
      description: '国内知名的视频弹幕网站',
      categoryId: video.id,
      icon: 'https://www.bilibili.com/favicon.ico'
    },
    {
      title: '优酷',
      url: 'https://www.youku.com',
      description: '视频网站，提供电影、电视剧等',
      categoryId: video.id,
      icon: 'https://css.ykimg.com/favicon.ico'
    },
    {
      title: '爱奇艺',
      url: 'https://www.iqiyi.com',
      description: '海量高清视频在线观看',
      categoryId: video.id,
      icon: 'https://www.iqiyi.com/favicon.ico'
    },
    {
      title: 'GitHub',
      url: 'https://github.com',
      description: '全球最大的代码托管平台',
      categoryId: dev.id,
      icon: 'https://github.githubassets.com/favicons/favicon.svg'
    },
    {
      title: 'Stack Overflow',
      url: 'https://stackoverflow.com',
      description: '程序员问答社区',
      categoryId: dev.id,
      icon: 'https://cdn.sstatic.net/Sites/stackoverflow/Img/favicon.ico'
    },
    {
      title: '掘金',
      url: 'https://juejin.cn',
      description: '代码社区，为程序员服务',
      categoryId: dev.id,
      icon: 'https://lf3-cdn-tos.bytescm.com/obj/static/xitu_juejin_web/favicon.ico'
    },
    {
      title: 'Dribbble',
      url: 'https://dribbble.com',
      description: '设计师作品展示平台',
      categoryId: design.id,
      icon: 'https://cdn.dribbble.com/assets/favicon-b38525e1ee2448d3e2c61d1e8b5b3f91.svg'
    },
    {
      title: 'Behance',
      url: 'https://www.behance.net',
      description: 'Adobe旗下的创意设计平台',
      categoryId: design.id,
      icon: 'https://a6.behance.net/15f7b971bf6f66f6fabd6e7d2bc49a69ac54e52c/img/favicon/apple-touch-icon.png'
    },
    {
      title: 'Figma',
      url: 'https://www.figma.com',
      description: '在线协作设计工具',
      categoryId: design.id,
      icon: 'https://static.figma.com/app/icon/1/favicon.ico'
    },
    {
      title: '飞书',
      url: 'https://www.feishu.cn',
      description: '字节跳动办公套件',
      categoryId: work.id,
      icon: 'https://s1.feishu.cn/web/favicon.ico'
    },
    {
      title: 'Notion',
      url: 'https://www.notion.so',
      description: '笔记和文档协作工具',
      categoryId: work.id,
      icon: 'https://www.notion.so/images/favicon.ico'
    },
    {
      title: 'Slack',
      url: 'https://slack.com',
      description: '团队沟通协作平台',
      categoryId: work.id,
      icon: 'https://slack.com/favicon.ico'
    }
  ];

  for (const site of sites) {
    await prisma.site.upsert({
      where: { url: site.url },
      update: {},
      create: site
    });
  }

  console.log('Sites created');

  console.log('Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
