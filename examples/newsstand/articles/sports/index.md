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
      - file: 02-young-bats.md
        role: standard
        boxStyle: tinted
  - page: 2
    template: block-grid
    columns: 6
    rows: 6
    blocks:
      - file: 03-manager-talk.md
        role: feature
        colSpan: 6
        rowSpan: 3
        imageSpan: 2
        headlineStyle: horizontal-banner
        tiers: 1
      - file: 04-bullpen-relay.md
        role: standard
        colSpan: 4
        rowSpan: 3
        headlineStyle: solid
      - file: 05-home-crowd-roar.md
        role: standard
        colSpan: 2
        rowSpan: 3
        boxStyle: double-frame
---
