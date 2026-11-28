---
title: グリモアスポーツ
category: スポーツ・速報
format: newspaper
theme: sports
scene: morning-table
order: 2
description: 速報・試合結果・データ分析を迫力の見出しとカラー写真で届けるスポーツ紙
startingIssueNumber: 142
articlesPerEdition: 6
sheets:
  - page: 1
    template: front-lead
    blocks:
      - file: 01-walkoff-win.md
        role: lead
        span: [2, 2]
        imageSpan: 3
        tiers: 2
      - file: 02-young-bats.md
        role: standard
  - page: 2
    template: standard-grid
    columns: 2
    blocks:
      - file: 03-manager-talk.md
        role: feature
        span: [2, 1]
        imageSpan: 2
        headlineOrientation: horizontal
        tiers: 1
      - file: 04-bullpen-relay.md
        role: standard
        span: [1, 1]
      - file: 05-home-crowd-roar.md
        role: standard
        span: [1, 1]
---
