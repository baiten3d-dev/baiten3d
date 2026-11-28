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
    template: photo-feature
    columns: 2
    blocks:
      - file: 03-weekend-books.md
        role: feature
        span: [2, 1]
        imageSpan: 2
        tiers: 1
      - file: 04-handwritten-notes.md
        role: standard
        span: [1, 1]
      - file: 05-bookshop-gatherings.md
        role: standard
        span: [1, 1]
---
