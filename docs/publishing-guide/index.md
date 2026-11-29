---
title: 週刊バイテン
category: 公開・運用
format: magazine
theme: editorial
scene: night-desk
writingMode: horizontal-tb
readingDirection: ltr
paperFinish: uncoated
binding: saddle
displayOnRack: true
order: 7
accentColor: "#9c2529"
paperTint: "#f7f3e8"
headlineFont: serif
photoTreatment: color
description: 静的ビルド・GitHub Pages公開・サブパス配置・displayOnRack陳列制御・バックナンバー＆SEO運用を中綴じ週刊ビジネス誌スタイルで徹底解説
cover:
  image: images/cover.avif
  overlay: false
  badge: 公開・運用特大号
  tagline: GitHub Pages公開・サブパス＆SEO設計
sheets:
  - page: 1
    template: magazine-toc
    sectionLabel: 目次
    blocks: []
  - page: 2
    template: magazine-feature
    sectionLabel: 徹底攻略
    blocks:
      - file: 01-static-build-and-pages.md
  - page: 3
    template: magazine-editorial
    sectionLabel: サブパス設計
    blocks:
      - file: 02-subpath-and-parent-site.md
  - page: 4
    template: magazine-editorial
    sectionLabel: 陳列と号運用
    blocks:
      - file: 03-rack-and-editions.md
  - page: 5
    template: magazine-editorial
    sectionLabel: SEOと性能
    blocks:
      - file: 04-seo-and-performance.md
---
