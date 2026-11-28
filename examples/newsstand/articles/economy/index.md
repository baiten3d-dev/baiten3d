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
        headlineStyle: solid
        tiers: 3
      - file: 02-column-sekkei.md
        role: column-box
  - page: 2
    template: block-grid
    columns: 6
    rows: 6
    blocks:
      - file: 03-static-platform.md
        role: feature
        colSpan: 2
        rowSpan: 6
        headlineStyle: ruled
        boxStyle: tinted
        tiers: 2
      - file: 04-org-standardization.md
        role: feature
        colSpan: 4
        rowSpan: 3
        headlineStyle: horizontal-banner
        tiers: 1
      - file: 05-design-asset-reuse.md
        role: standard
        colSpan: 4
        rowSpan: 3
        boxStyle: framed
        tiers: 1
---
