---
title: 日刊設計経済
category: 経済・設計
format: newspaper
theme: ledger
scene: night-desk
order: 3
accentColor: "#1f4d35"
paperTint: "#f2ebd8"
photoTreatment: monochrome
headlineFont: serif
kioskPreview: ledger
masthead:
  variant: classic-frame
  pattern: dots
  font: serif
  showPageLabel: true
description: システム設計・AI投資・Web基盤の競争力を端正な12段組み経済紙面で読み解く専門紙
startingIssueNumber: 142
articlesPerEdition: 16
sheets:
  - page: 1
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 01-ai-design-investment.md
        role: lead
        col: 2
        row: 1
        colSpan: 3
        rowSpan: 6
        imageSpan: 2
        headlineStyle: solid
        tiers: 2
      - file: 03-static-platform.md
        role: feature
        col: 5
        row: 1
        colSpan: 2
        rowSpan: 6
        headlineStyle: ruled
        tiers: 3
      - file: 06-market-pulse.md
        role: standard
        col: 1
        row: 7
        colSpan: 1
        rowSpan: 4
        boxStyle: tinted
        tiers: 2
      - file: 04-org-standardization.md
        role: standard
        col: 2
        row: 7
        colSpan: 3
        rowSpan: 4
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 05-design-asset-reuse.md
        role: standard
        col: 5
        row: 7
        colSpan: 2
        rowSpan: 4
        boxStyle: framed
        tiers: 2
      - file: 02-column-sekkei.md
        role: column-box
        col: 1
        row: 11
        colSpan: 6
        rowSpan: 2
  - page: 2
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 07-capex-shift.md
        role: feature
        col: 1
        row: 1
        colSpan: 2
        rowSpan: 12
        boxStyle: tinted
        headlineStyle: ruled
        tiers: 4
      - file: 08-cloud-cost-audit.md
        role: feature
        col: 3
        row: 1
        colSpan: 4
        rowSpan: 6
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 09-saas-margin-study.md
        role: standard
        col: 3
        row: 7
        colSpan: 4
        rowSpan: 6
        boxStyle: framed
        tiers: 2
  - page: 3
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 10-architecture-board.md
        role: feature
        col: 1
        row: 1
        colSpan: 4
        rowSpan: 6
        headlineStyle: solid
        tiers: 3
      - file: 11-tech-debt-accounting.md
        role: standard
        col: 5
        row: 1
        colSpan: 2
        rowSpan: 6
        headlineStyle: ruled
        tiers: 3
      - file: 12-global-dev-hub.md
        role: standard
        col: 1
        row: 7
        colSpan: 3
        rowSpan: 6
        boxStyle: framed
        tiers: 3
      - file: 13-vendor-lockin-hedge.md
        role: standard
        col: 4
        row: 7
        colSpan: 3
        rowSpan: 6
        boxStyle: tinted
        tiers: 3
  - page: 4
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 14-quarterly-index.md
        role: feature
        col: 1
        row: 1
        colSpan: 6
        rowSpan: 5
        headlineStyle: horizontal-banner
        tiers: 1
      - file: 15-longterm-capital.md
        role: standard
        col: 1
        row: 6
        colSpan: 4
        rowSpan: 7
        headlineStyle: ruled
        tiers: 3
      - file: 16-econ-bookshelf.md
        role: standard
        col: 5
        row: 6
        colSpan: 2
        rowSpan: 7
        boxStyle: double-frame
        tiers: 3
---
