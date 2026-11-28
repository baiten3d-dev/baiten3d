---
title: 夕刊くらし新報
category: カルチャー
format: newspaper
theme: culture
scene: cafe-table
order: 4
description: 喫茶店・本・手仕事・週末の過ごし方を静かな夕刊紙面で味わうカルチャー紙
startingIssueNumber: 142
articlesPerEdition: 6
sheets:
  - page: 1
    template: front-lead
    blocks:
      - file: 01-cafe-and-paper.md
        role: lead
        span: [2, 2]
        imageSpan: 2
        tiers: 2
      - file: 02-column-yuhi.md
        role: column-box
  - page: 2
    template: block-grid
    columns: 6
    rows: 6
    blocks:
      - file: 03-weekend-books.md
        role: feature
        colSpan: 6
        rowSpan: 3
        imageSpan: 2
        headlineStyle: photo-overlay
        overlayPosition: right
        overlayTone: paper
        tiers: 1
      - file: 04-handwritten-notes.md
        role: standard
        colSpan: 3
        rowSpan: 3
        boxStyle: double-frame
      - file: 05-bookshop-gatherings.md
        role: standard
        colSpan: 3
        rowSpan: 3
        headlineStyle: plain
---
