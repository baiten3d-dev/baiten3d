---
title: IT情報新聞
category: IT・技術
format: newspaper
theme: it-broadsheet
scene: morning-table
order: 1
description: Web技術・3D描画・アーキテクチャ・SEO設計を縦書き紙面で届ける技術専門紙
startingIssueNumber: 142
articlesPerEdition: 6
sheets:
  - page: 1
    template: front-lead
    blocks:
      - file: 01-webgpu-era.md
        role: lead
        span: [2, 2]
        imageSpan: 2
      - file: 02-column-denno.md
        role: column-box
  - page: 2
    template: standard-grid
    blocks:
      - file: 03-light-3d-cwv.md
        role: feature
        span: [2, 1]
      - file: 04-seo-vertical-grid.md
        role: standard
      - file: 05-webgpu-a11y.md
        role: standard
editions:
  - id: extra-v1-launch
    kind: extra
    title: Baiten3D v1.0 正式発表
    publishedAt: "2026-11-25"
    articles:
      - extra-v1-launch.md
  - id: special-seo-vertical
    kind: special
    title: SEOと縦書き立体紙面の全設計
    publishedAt: "2026-11-20"
    articles:
      - special-seo-architecture.md
---
