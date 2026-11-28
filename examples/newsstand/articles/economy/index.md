---
title: 日刊設計経済
category: 経済・設計
format: newspaper
theme: economic
scene: night-desk
order: 3
description: システム設計・AI投資・Web基盤の競争力を端正な経済紙面で読み解く専門紙
startingIssueNumber: 142
articlesPerEdition: 6
sheets:
  - page: 1
    template: front-lead
    blocks:
      - file: 01-ai-design-investment.md
        role: lead
        span: [2, 2]
        imageSpan: 2
        tiers: 3
      - file: 02-column-sekkei.md
        role: column-box
  - page: 2
    template: multi-column
    columns: 3
    blocks:
      - file: 03-static-platform.md
        role: feature
        span: [1, 2]
        tiers: 2
      - file: 04-org-standardization.md
        role: feature
        span: [2, 1]
        headlineOrientation: horizontal
        tiers: 1
      - file: 05-design-asset-reuse.md
        role: standard
        span: [2, 1]
        tiers: 1
---
