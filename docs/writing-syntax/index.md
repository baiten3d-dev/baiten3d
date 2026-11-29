---
title: 組版・書き方ハンドブック
category: 文法・組版
format: magazine
theme: classic
scene: morning-table
writingMode: horizontal-tb
readingDirection: ltr
paperFinish: matte
binding: perfect
displayOnRack: true
order: 6
accentColor: "#0f766e"
paperTint: "#faf9f6"
headlineFont: sans
photoTreatment: color
description: 媒体定義 index.md、新聞12段組みと統一トークン、雑誌・週刊誌の横書き/縦書きと H2 改ページ、表紙1枚絵と1P1画像、図表・コード・Mermaid記法の完全リファレンス
cover:
  image: images/cover.webp
  overlay: false
  badge: 文法・トークン完全収録
  tagline: 新聞12段組みから雑誌・1P1画像まで
sheets:
  - page: 1
    template: magazine-toc
    sectionLabel: CONTENTS
    blocks: []
  - page: 2
    template: magazine-feature
    sectionLabel: INDEX.MD
    blocks:
      - file: 01-publication-index.md
  - page: 3
    template: magazine-editorial
    sectionLabel: NEWSPAPER TOKENS
    blocks:
      - file: 02-newspaper-layout.md
  - page: 4
    template: magazine-editorial
    sectionLabel: MAGAZINE & PAGINATION
    blocks:
      - file: 03-magazine-and-pagination.md
  - page: 5
    template: magazine-editorial
    sectionLabel: COVER & 1P1IMAGE
    blocks:
      - file: 04-cover-and-manga-pages.md
  - page: 6
    template: magazine-editorial
    sectionLabel: MARKDOWN & FIGURES
    blocks:
      - file: 05-markdown-and-figures.md
---
