---
title: バイテン開発新報
category: リリース・技術
format: newspaper
theme: classic
scene: morning-table
order: 1
accentColor: "#2c4663"
paperTint: "#ece7dc"
photoTreatment: monochrome
headlineFont: serif
kioskPreview: broadsheet
masthead:
  variant: classic-frame
  pattern: diagonal
  font: serif
  showPageLabel: true
description: Baiten3D の公式リリースノート・新機能速報・設計アーキテクチャを12段組み縦書き紙面でお届けする公式新聞
startingIssueNumber: 142
articlesPerEdition: 19
sheets:
  - page: 1
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 01-webgpu-era.md
        role: lead
        col: 2
        row: 1
        colSpan: 3
        rowSpan: 6
        imageSpan: 2
        headlineStyle: solid
        tiers: 2
      - file: 03-light-3d-cwv.md
        role: feature
        col: 5
        row: 1
        colSpan: 2
        rowSpan: 6
        headlineStyle: ruled
        tiers: 3
      - file: 09-front-brief-css.md
        role: standard
        col: 1
        row: 7
        colSpan: 1
        rowSpan: 4
        boxStyle: tinted
        tiers: 2
      - file: 04-seo-vertical-grid.md
        role: standard
        col: 2
        row: 7
        colSpan: 3
        rowSpan: 4
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 06-vertical-css-notes.md
        role: standard
        col: 5
        row: 7
        colSpan: 2
        rowSpan: 4
        boxStyle: framed
        tiers: 2
      - file: 02-column-denno.md
        role: column-box
        col: 1
        row: 11
        colSpan: 4
        rowSpan: 2
      - file: 10-release-watch.md
        role: standard
        col: 5
        row: 11
        colSpan: 2
        rowSpan: 2
        boxStyle: tinted
        tiers: 1
  - page: 2
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 05-webgpu-a11y.md
        role: feature
        col: 1
        row: 1
        colSpan: 4
        rowSpan: 6
        headlineStyle: horizontal-banner
        tiers: 3
      - file: 11-edge-ssr-cache.md
        role: standard
        col: 5
        row: 1
        colSpan: 2
        rowSpan: 6
        headlineStyle: ruled
        tiers: 3
      - file: 12-wasm-image-codec.md
        role: standard
        col: 1
        row: 7
        colSpan: 3
        rowSpan: 6
        boxStyle: framed
        tiers: 3
      - file: 13-design-token-pipeline.md
        role: standard
        col: 4
        row: 7
        colSpan: 3
        rowSpan: 6
        headlineStyle: solid
        tiers: 3
  - page: 3
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 14-vertical-writing-spec.md
        role: feature
        col: 1
        row: 1
        colSpan: 2
        rowSpan: 12
        boxStyle: tinted
        headlineStyle: ruled
        tiers: 4
      - file: 15-browser-font-metrics.md
        role: feature
        col: 3
        row: 1
        colSpan: 4
        rowSpan: 6
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 16-svg-print-fidelity.md
        role: standard
        col: 3
        row: 7
        colSpan: 2
        rowSpan: 6
        boxStyle: framed
        tiers: 3
      - file: 17-ci-visual-diff.md
        role: standard
        col: 5
        row: 7
        colSpan: 2
        rowSpan: 6
        headlineStyle: solid
        tiers: 3
  - page: 4
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 18-oss-monorepo-report.md
        role: feature
        col: 1
        row: 1
        colSpan: 6
        rowSpan: 5
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 19-dev-desk-interview.md
        role: standard
        col: 1
        row: 6
        colSpan: 3
        rowSpan: 7
        headlineStyle: ruled
        imageSpan: 2
        tiers: 2
      - file: 20-bench-summary.md
        role: standard
        col: 4
        row: 6
        colSpan: 3
        rowSpan: 4
        boxStyle: framed
        tiers: 1
      - file: 21-tech-glossary.md
        role: standard
        col: 4
        row: 10
        colSpan: 3
        rowSpan: 3
        boxStyle: double-frame
        tiers: 1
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
