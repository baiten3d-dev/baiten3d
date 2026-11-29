---
title: グリモアスポーツ
category: スポーツ・速報
format: newspaper
theme: bold
scene: morning-table
order: 2
accentColor: "#c71a22"
paperTint: "#efeae0"
photoTreatment: color
headlineFont: sans
kioskPreview: impact
masthead:
  variant: solid-banner
  pattern: none
  font: sans
  showPageLabel: false
description: 速報・試合結果・データ分析を迫力の見出しとカラー写真で届けるスポーツ紙
startingIssueNumber: 142
articlesPerEdition: 16
sheets:
  - page: 1
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 01-walkoff-win.md
        role: lead
        col: 2
        row: 1
        colSpan: 5
        rowSpan: 7
        imageSpan: 3
        headlineStyle: photo-overlay
        overlayPosition: right
        overlayTone: sports-impact
        overlayBadge: 日本シリーズ第4戦
        tiers: 2
      - file: 06-boxscore-flash.md
        role: standard
        col: 1
        row: 7
        colSpan: 1
        rowSpan: 6
        boxStyle: tinted
        tiers: 2
      - file: 02-young-bats.md
        role: feature
        col: 2
        row: 8
        colSpan: 3
        rowSpan: 5
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 05-home-crowd-roar.md
        role: standard
        col: 5
        row: 8
        colSpan: 2
        rowSpan: 5
        boxStyle: double-frame
        tiers: 2
  - page: 2
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 03-manager-talk.md
        role: feature
        col: 1
        row: 1
        colSpan: 6
        rowSpan: 6
        imageSpan: 2
        headlineStyle: photo-overlay
        overlayPosition: left
        overlayTone: sports-yellow
        overlayBadge: 監督激白
        tiers: 1
      - file: 04-bullpen-relay.md
        role: standard
        col: 1
        row: 7
        colSpan: 4
        rowSpan: 6
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 07-pitch-velocity-data.md
        role: standard
        col: 5
        row: 7
        colSpan: 2
        rowSpan: 6
        boxStyle: framed
        tiers: 2
  - page: 3
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 08-pennant-race.md
        role: feature
        col: 1
        row: 1
        colSpan: 4
        rowSpan: 6
        headlineStyle: horizontal-banner
        tiers: 2
      - file: 09-farm-prospect.md
        role: standard
        col: 5
        row: 1
        colSpan: 2
        rowSpan: 6
        headlineStyle: solid
        tiers: 3
      - file: 10-defense-metrics.md
        role: standard
        col: 1
        row: 7
        colSpan: 3
        rowSpan: 6
        boxStyle: framed
        tiers: 2
      - file: 11-visitor-report.md
        role: standard
        col: 4
        row: 7
        colSpan: 3
        rowSpan: 6
        headlineStyle: ruled
        tiers: 3
  - page: 4
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 12-next-starter-preview.md
        role: feature
        col: 1
        row: 1
        colSpan: 3
        rowSpan: 7
        headlineStyle: solid
        tiers: 3
      - file: 13-catcher-lead-notes.md
        role: standard
        col: 4
        row: 1
        colSpan: 3
        rowSpan: 7
        headlineStyle: ruled
        tiers: 3
      - file: 14-season-standings.md
        role: standard
        col: 1
        row: 8
        colSpan: 4
        rowSpan: 5
        boxStyle: framed
        tiers: 1
      - file: 15-stadium-gourmet.md
        role: standard
        col: 5
        row: 8
        colSpan: 2
        rowSpan: 5
        boxStyle: tinted
        tiers: 2
---
