---
name: Git Bulk Maestro
description: GitHub / GitLab の複数リポジトリに対する一括操作ツールの Web UI(shadcn/ui new-york の定番の管理画面)
colors:
  background: "oklch(0.17 0.006 255)"
  foreground: "oklch(0.95 0.004 255)"
  card: "oklch(0.195 0.007 255)"
  popover: "oklch(0.21 0.008 255)"
  primary: "oklch(0.56 0.14 152)"
  primary-foreground: "oklch(0.99 0 0)"
  secondary: "oklch(0.25 0.008 255)"
  muted: "oklch(0.23 0.008 255)"
  muted-foreground: "oklch(0.7 0.012 255)"
  accent: "oklch(0.25 0.009 255)"
  border: "oklch(0.29 0.009 255)"
  input: "oklch(0.33 0.01 255)"
  ring: "oklch(0.62 0.13 152)"
  success: "oklch(0.75 0.16 152)"
  warning: "oklch(0.8 0.13 80)"
  destructive: "oklch(0.68 0.18 25)"
  sidebar: "oklch(0.145 0.006 255)"
  sidebar-foreground: "oklch(0.82 0.008 255)"
  sidebar-accent: "oklch(0.22 0.008 255)"
  sidebar-accent-foreground: "oklch(0.97 0.004 255)"
  sidebar-border: "oklch(0.25 0.008 255)"
  background-light: "oklch(0.985 0.003 255)"
  foreground-light: "oklch(0.22 0.012 255)"
  card-light: "oklch(1 0 0)"
  popover-light: "oklch(1 0 0)"
  primary-light: "oklch(0.53 0.14 152)"
  secondary-light: "oklch(0.965 0.004 255)"
  muted-light: "oklch(0.97 0.004 255)"
  muted-foreground-light: "oklch(0.5 0.014 255)"
  accent-light: "oklch(0.955 0.005 255)"
  border-light: "oklch(0.91 0.006 255)"
  input-light: "oklch(0.88 0.008 255)"
  ring-light: "oklch(0.53 0.14 152)"
  success-light: "oklch(0.5 0.13 152)"
  warning-light: "oklch(0.51 0.11 70)"
  destructive-light: "oklch(0.54 0.2 27)"
  sidebar-light: "oklch(0.975 0.004 255)"
  sidebar-foreground-light: "oklch(0.35 0.014 255)"
  sidebar-accent-light: "oklch(0.93 0.006 255)"
  sidebar-accent-foreground-light: "oklch(0.2 0.012 255)"
  sidebar-border-light: "oklch(0.91 0.006 255)"
typography:
  headline:
    fontFamily: "Geist, Noto Sans JP, Hiragino Kaku Gothic ProN, Yu Gothic, system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist, Noto Sans JP, Hiragino Kaku Gothic ProN, Yu Gothic, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  body:
    fontFamily: "Geist, Noto Sans JP, Hiragino Kaku Gothic ProN, Yu Gothic, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  label:
    fontFamily: "Geist, Noto Sans JP, Hiragino Kaku Gothic ProN, Yu Gothic, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
  ref:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 400
    fontFeature: "tnum"
  ref-small:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  hairline: "6px"
  inline: "10px"
  cell: "8px"
  panel-x: "16px"
  panel-y: "12px"
  section: "24px"
  page-x-mobile: "16px"
  page-x: "32px"
  header-height: "48px"
  sidebar-width: "16rem"
  content-max: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "oklch(0.56 0.14 152 / 0.9)"
  button-outline:
    backgroundColor: "oklch(0.33 0.01 255 / 0.3)"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-outline-hover:
    backgroundColor: "oklch(0.33 0.01 255 / 0.5)"
  button-ghost:
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  button-ghost-hover:
    backgroundColor: "oklch(0.25 0.009 255 / 0.5)"
  input:
    backgroundColor: "oklch(0.33 0.01 255 / 0.3)"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "4px 12px"
  panel:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
  panel-toolbar:
    padding: "12px 16px"
    typography: "{typography.title}"
  table-head:
    textColor: "{colors.foreground}"
    height: "40px"
    padding: "0 8px"
  status-pill-target:
    backgroundColor: "oklch(0.75 0.16 152 / 0.12)"
    textColor: "{colors.success}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  status-pill-warning:
    backgroundColor: "oklch(0.8 0.13 80 / 0.12)"
    textColor: "{colors.warning}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  status-pill-excluded:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  status-pill-pending:
    backgroundColor: "oklch(0.56 0.14 152 / 0.12)"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  status-pill-failed:
    backgroundColor: "oklch(0.68 0.18 25 / 0.12)"
    textColor: "{colors.destructive}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  new-ref-chip:
    backgroundColor: "oklch(0.75 0.16 152 / 0.1)"
    textColor: "{colors.success}"
    typography: "{typography.ref}"
    rounded: "{rounded.md}"
    padding: "2px 6px"
  execute-bar:
    backgroundColor: "{colors.card}"
    padding: "12px 16px"
  app-header:
    backgroundColor: "{colors.background}"
    height: "48px"
    padding: "0 16px"
  sidebar:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.sidebar-foreground}"
    width: "16rem"
  sidebar-item-active:
    backgroundColor: "{colors.sidebar-accent}"
    textColor: "{colors.sidebar-accent-foreground}"
    rounded: "{rounded.md}"
---

# Design System: Git Bulk Maestro

## Overview

**Creative North Star: "実行前の点検表(The Pre-flight Ledger)"**

Git Bulk Maestro の Web UI は、shadcn/ui new-york の定番の管理画面(左のサイドバー、上端の細いヘッダー、カードとデータ表)を土台に、独自の世界観を持ち込まずに隅々まで丁寧に仕上げる方針を取る。個性は書体や装飾ではなく**状態の表現**に置く。画面の主役は一括操作のプレビュー表で、利用者が「どのリポジトリに何が作られ、どれが対象外か」を1枚の表で確信してから実行することを、色・余白・配置の全部が支援する。

地は少し寒色(hue 255)を帯びたニュートラルで、彩度を持つのは GitHub の緑に寄せた主要操作と「対象」の状態、注意の琥珀、失敗と作れない理由の赤だけに限定する。既定はダーク(`:root`)で、ライトは `html[data-theme="light"]` で同じ役割の値を差し替える。密度は高めで、本文は 14px、ref の名前・タグ・件数は等幅かつ表形式の数字で桁を揃える。境界は 1px の線、影は最小限、動きは状態の切り替えの 200ms に限る。

仕上げの物差しは GitHub と shadcn/ui の公式ブロックで、余白・書体の階層・状態の見せ方の水準を合わせるが、見た目を写すことはしない。

**Key Characteristics:**
- shadcn/ui new-york の部品をそのまま土台にし、トークンの値だけで性格を決める
- 寒色を帯びたグレーの地 + 緑のアクセント1系統(主要操作・選択・対象)
- 状態色は 対象=緑、注意=琥珀、対象外=淡い地と灰色、作れない・衝突・失敗=赤
- ref・リポジトリ名・件数は Geist Mono と `tabular-nums`
- 1px の境界と tonal layering で奥行きを作り、影は常駐パネルにだけ強く掛ける
- ダークが既定、ライトは同じ役割の値を差し替えるだけ

## Colors

寒色を帯びたグレーの階層に、同じ hue 152 の緑を2段(主要操作の `primary` と状態の `success`)、琥珀と赤を1つずつ添えた配色。全トークンは `app/globals.css` の oklch が正典で、frontmatter の `-light` 付きのキーはライトテーマの値。

### Primary
- **GitHub グリーン(Primary)** (`primary` / `primary-light`): 主要操作の塗りのボタン(「9 件にタグを作成」などの実行の CTA)、選択中のナビゲーションのアイコン、`caret-color`、選択範囲(`color-mix(in oklch, var(--primary) 28%, transparent)`)、「処理中」の点。`sidebar-primary` は同値。
- **フォーカスリング(Ring)** (`ring` / `ring-light`): `focus-visible` の 3px のリング(`ring/50`)と既定の `outline-ring/50`。ダークでは primary より一段明るい。

### Secondary
- **状態の緑(Success)** (`success` / `success-light`): 「対象」と実行が成功した状態(「作成済み」「変更済み」)、新しく作られる ref のチップ、件数の「対象」の点、接続中の印、成功件数。primary と同じ hue で、ダークでは文字として読めるよう明度を上げてある。

### Tertiary
- **注意の琥珀(Warning)** (`warning` / `warning-light`): 「注意」の状態(対象だが実行すると失敗する見込み)、実行バーの補足、未反映の個別入力欄の枠(`border-warning`)。ライトでは文字の可読性のため hue 70・明度 0.51 まで沈める。
- **失敗の赤(Destructive)** (`destructive` / `destructive-light`): 「失敗」「取得失敗」の状態、作れない・衝突する対象外の理由の文字、エラーの空状態のアイコン地(`destructive/10`)。

### Neutral
- **地(Background)** (`background` / `background-light`): 本文の地とヘッダーの地。
- **面(Card)** (`card` / `card-light`): プレビューの枠・設定の帯・前回の実行・実行バーの面。ダークでは地より一段明るく、ライトでは純白。
- **浮遊面(Popover)** (`popover` / `popover-light`): 右下の実行の進行状況、メニュー、コマンドパレット。
- **沈んだ地(Sidebar)** (`sidebar` / `sidebar-light`): サイドバーだけの別のニュートラル。本文の地より一段沈める。選択中の項目は `sidebar-accent`、境界は `sidebar-border`。
- **淡い地(Muted / Secondary / Accent)**: 対象外の状態の地(`muted`)、hover の地(`accent`、表の行は `muted/50`)、補助の面(`muted/40` の前提条件の注記)。
- **淡い文字(Muted Foreground)** (`muted-foreground` / `muted-foreground-light`): 説明文、表の対象外の行、Namespace の接頭辞、差分なしの理由、時刻。
- **境界と入力(Border / Input)**: 1px の線はすべて `border`。入力欄の線と、ダークの入力・outline ボタンの地(`input/30`)、スクロールバーの色は `input`。

### Named Rules

**The One Green Rule.** 彩度を持つ色は緑・琥珀・赤の3系統だけ。緑は主要操作・選択・対象/成功の状態に限り、装飾や見出しに使わない。

**The Honest Grey Rule.** 対象外は誤りではなく情報なので、淡い地(`muted`)と灰色の文字で出す。赤は「作れない・衝突する」理由(自動採番できない、同名がある など)と失敗にだけ使う。「差分がない」は灰色のまま。判定できないものを緑で塗らない。

**The Paired Theme Rule.** 新しい色はダークとライトの両方に同じ役割で定義する。片方だけの値やハードコードの色を置かない。

## Typography

**Display Font:** なし(見出しも本文と同じ Geist)
**Body Font:** Geist(和文は Noto Sans JP、続いて Hiragino Kaku Gothic ProN, Yu Gothic, system-ui)
**Label/Mono Font:** Geist Mono(ui-monospace, SFMono-Regular, Menlo)

**Character:** shadcn/ui の公式ブロックと同じ Geist / Geist Mono に Noto Sans JP を重ねた、定番で中立な組み合わせ。個性は書体に持たせず、ref を等幅で組むことで「機械が作る値」と「人が読む説明」を区別する。すべて `next/font` でビルド時にセルフホストする。

### Hierarchy
- **Headline** (600, 1.5rem, 2rem, `tracking-tight`, `text-balance`): 画面の見出し(`PageHeader`)。1画面に1つ。
- **Title** (600, 0.875rem, 1.25rem): パネルのツールバーの見出し(「プレビュー」「前回の実行」)、強調した件数。
- **Body** (400, 0.875rem, 1.25rem): 本文・表のセル・説明。見出しの説明文は `leading-relaxed`、最大 72ch。
- **Label** (500, 0.75rem, 1rem): 状態のピル、補足の注記、Kbd。大文字化や字間の拡張はしない。
- **Ref** (Geist Mono 400, 13px): リポジトリ名、タグ・ブランチ名、パス、作られる値。狭い場所や補助行は 0.75rem。

### Named Rules

**The Monospaced Ref Rule.** リポジトリ名・タグ名・ブランチ名・パスは必ず Geist Mono(13px か 12px)で組み、件数・時刻・表は `tabular-nums` で桁を揃える(`table`, `code`, `kbd` には base layer で既定化済み)。

**The Single Family Rule.** 見出し専用の表示書体を足さない。階層は大きさ(24px と 14px)と太さ(600 と 400/500)だけで作る。

## Layout

- **骨格:** 左に幅 16rem(アイコンのみに畳むと 3rem、モバイルではシートで 18rem)のサイドバー、上端に高さ 48px で `sticky` のヘッダー(サイドバーの開閉、パンくず、⌘K の検索、テーマ切替。対象の選択は置かない)。本文は `px-4 pt-6 pb-10`、`md` 以上で `px-8 pt-8`。一括操作の5画面と差分レポート・ブランチ・タグ検索の7画面は、本文の最大幅を `max-w-7xl` にして、`lg` 以上で右に幅 17rem の「対象リポジトリ」の固定パネル(`sticky`。頭に件数、続けて Namespace の切替・名前の絞り込み・チェックの一覧・「すべて選択」「すべて解除」。「完了」は無い)を置く(`TargetPanelLayout`)。`lg` 未満では固定パネルを出さず、見出しの下に対象の要約(`TargetRepositoriesSummary`。フォルダのアイコン・Namespace・「n / m 件」・outline の「選択を変更」)を置き、ボタンから下に出るシートで同じ選択を行う。ダッシュボードは、見出しの右(`PageHeader` の `actions`)に Namespace の切替(`NamespaceSwitch`。outline のボタンから開く Popover)を置き、リポジトリの選択は表の行のチェックで行う。
- **本文の幅:** ダッシュボード・接続設定・読み込み中は `max-w-6xl`(72rem)、固定パネルの7画面は `max-w-7xl` の中央寄せで、見出しは固定パネルの上に全幅で出し、パネルは見出しの下の設定の帯の上端から始める。要素の縦の間隔は 24px(`gap-6`)。
- **操作画面の並び:** 見出し → 1段の設定の帯 → プレビューの枠(ツールバー・表・実行バー)→ 前回の実行。設定のカードを縦に積んで表を押し下げない。設定の帯は `md` 以上で `minmax(0,20rem)` と残りの2列、帯の下端は `border-t` で区切った補助の行。
- **パネルの内側の余白:** ツールバーと実行バーは 16px × 12px(`px-4 py-3`)、設定の帯は 16px(`md` で 20px)。要素間の小さい間隔は 6px(`gap-1.5`)と 10px(`gap-2.5`)を基本にする。
- **表の密度:** 見出しの行 40px、セルの余白 8px、先頭と末尾の列だけ 16px(`pl-4` / `pr-4`)で枠の余白と揃える。ページングせず全件を出す。
- **レスポンシブ:** `sm` 未満では状態の列と最新タグの列を畳み、リポジトリ名の下に重ねて出す。ダッシュボードは、デフォルトブランチ・最新タグ・直近の CI の列を畳み、リポジトリ名の下に「デフォルトブランチと最新タグ」「CI の状態のピル」の2段で重ねる(取得に失敗した列の理由は、ピルの外の下に出す)。Namespace の接頭辞とパンくずを省く。実行バーは `sm` 以上で表の下端に `sticky`、狭い画面では貼り付けずに表の後ろに置き、ボタンを全幅にする。
- **常駐の進行状況:** 実行の進行状況は右下に固定(`sm` 以上で幅 26rem、`right-6 bottom-6`、実行バーがある画面では `bottom-24`)。狭い画面では左右 12px を空けた全幅で、固定せず本文の末尾に `sticky` で置く(ページの最後の要素に重ならず、スクロール中は画面の下端に残る。結果の一覧を開いて高さが変わっても同じ)。操作の行(「リポジトリごとの結果」「失敗分のみ再実行」)は幅に収まらなければ折り返し、横スクロールを生じさせない。`sm` 以上で、実行を始めたプレビューの実行バーが進み具合を出しているあいだ(`[data-run-progress]` がある間)はこのパネルを隠し、表の状態列を覆わない。

## Elevation & Depth

奥行きは主に tonal layering(沈んだサイドバー < 地 < 面 < 浮遊面)と 1px の境界で作り、影はほぼ使わない。パネルは境界線が主で、影は付けても `shadow-xs` まで。唯一はっきりした影を持つのは、画面をまたいで常駐する実行の進行状況で、表の上に浮くことを示すために使う。

### Shadow Vocabulary
- **極小の持ち上げ** (`shadow-xs`): プレビューの枠、ダッシュボードの表の枠、outline ボタン、入力欄。
- **常駐パネル** (`box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.35), 0 2px 6px -2px rgb(0 0 0 / 0.2)`): 右下の実行の進行状況だけ。

### Named Rules

**The Line-First Rule.** 面の区切りは 1px の `border` で行い、影で区切らない。強い影は画面をまたいで浮く要素にだけ許す。

## Shapes

角は `--radius: 0.5rem` を起点にした小さめの段で統一する。操作部品(ボタン・入力・セレクト・ref のチップ・Kbd・ナビゲーションの項目)は 6px(`rounded-md`)、パネル(プレビューの枠・設定の帯・前回の実行・進行状況・注記)は 12px(`rounded-xl`)。状態のピル、状態の点、件数の点だけが完全な円(`rounded-full`)。実行バーはパネルの下端の角(`rounded-b-xl`)を引き継ぐ。境界はすべて 1px の実線で、空状態の枠だけが破線(`border-dashed`)。

## Components

### Buttons
簡素で確実、主要操作は1画面に1つの塗り。
- **Shape:** 6px の角丸(`rounded-md`)、アイコンは 16px で文字の左。
- **Primary:** `primary` の地に白い文字、高さ 36px・左右 16px(アイコン付きは 12px)。実行の CTA は件数を文言に含める(「9 件にタグを作成」)。
- **Hover / Focus:** hover で地を 90% に、`focus-visible` で `ring` の 3px のリング(50%)。無効時は不透明度 50%。
- **Outline / Ghost:** 補助の操作(「プレビューを作成」「再試行」「失敗分のみ再実行」)は outline、パネル内の軽い操作(「作り直す」、結果の開閉)は ghost。いずれも小さい版(高さ 32px)が基本。
- **Destructive:** 赤の塗り(ダークは 60%)。危険操作の確認にだけ使う。

### Status Pill(シグネチャ)
プレビューの各行の状態を出す、このシステムの個性の中心。
- **Style:** 高さ 20px、左右 8px、`rounded-full`、12px・500 の文字、左に 6px の色の点。地は状態色の 12%、文字は状態色。
- **状態:** 対象=緑(`success`)/ 注意=琥珀(`warning`)/ 対象外=`muted` の地と灰色の文字・灰色の点 / 処理中=`primary/12` の地に通常の文字、点が `primary` で `animate-pulse` / 成功=緑(語は操作の定義が種別ごとに持つ。作成の3種別は「作成済み」、デフォルトブランチ変更は「変更済み」、CI 実行は「開始済み」) / 失敗・取得失敗=赤。
- **CiRun の状態:** CI 実行の一覧の「直近の CI」の列は、同じピルの形に新しい色を足さず次の対応で出す(部品は `CiRunStatus`)。実行中=`primary/12` の地に `animate-pulse` の点 / 成功=緑 / 失敗=赤 / 待機中・キャンセル・その他・実行なし=灰。CiRun のページがあればピルがリンクになる。
- **部品:** ピルは `StatusPill`(色の種類は `success`・`warning`・`danger`・`muted`・`active`・`outline`)、ピルと理由の文を並べる枠は `StatusWithNote`(同じディレクトリ)。`RowStatus`・`CiRunStatus`・`DiffStatus`・`RefSearchStatus` は状態から色の種類と語を決めるだけで、形と色は持たない。プラットフォーム上のページへのリンクは `ExternalLink` が持つ(下線は `border` 色、ホバーで `foreground`、フォーカスの輪つき)。
- **理由の文:** ピルの右(狭い画面では下)に 14px で出す。対象外の理由は既定で灰色、作れない・衝突する理由だけ赤。注意と失敗の理由は折り返して読み切らせ、ほかは広い画面で1行に省略。成功は作ったものへのリンク(等幅 13px、下線は `border` 色)。
- **遷移:** 対象 → 処理中 → 成功/失敗は、同じ要素の色だけを 200ms で切り替える。`prefers-reduced-motion` では遷移も点の明滅も止める。待機と実行中は「処理中」にまとめる。

### Cards / Containers(パネル)
- **Corner Style:** 12px(`rounded-xl`)。
- **Background:** `card`。注記の類(前提条件の案内)は `muted/40`。
- **Shadow Strategy:** なし、またはプレビューの枠と一覧の表で `shadow-xs`(Elevation & Depth 参照)。
- **Border:** 1px の `border`。ツールバーの下と実行バーの上を `border-b` / `border-t` で区切る。
- **Internal Padding:** ツールバー 16px × 12px、設定の帯 16〜20px。shadcn の `Card` 部品は使わず、`section` に同じ値を直接当てる。

### Preview Panel と Execute Bar
- **ツールバー:** 左に「プレビュー」の見出しと件数(8px の点 + 灰色のラベル + 600 の数字。対象=緑の点、対象外=`muted-foreground/60` の点、取得失敗は1件以上のときだけ赤)。右に時計のアイコン付きの「HH:MM 時点で固定」(12px・灰色、右に `InfoHint` の小さい印で意味を補う)と ghost の「作り直す」。
- **表:** 列は リポジトリ・最新タグ・→ 新しいタグ・状態。対象外の行は文字全体を `muted-foreground` に落とし、リポジトリ名だけ対象の行で `foreground` に戻す。作られる ref は対象なら `success/10` の地の 6px のチップに緑の 500、対象外なら灰色の文字だけ。
- **Execute Bar:** 表の下端に `sticky` で貼り付く `card` の帯。左に「`main` の最新コミットに、9 件のタグを作成します」の1文(件数は 600 + `tabular-nums`、ref は等幅)、補足は 12px の琥珀。右端に primary の実行ボタン。
- **実行中の Execute Bar:** そのプレビューから始めた実行の最中は、左の1文を進み具合に差し替える(`role="status"`):primary の回転アイコン、500 の「実行中」、「n / N 件」(完了数を 600 + `tabular-nums`)、失敗が1件以上なら赤の「失敗 n 件」、その下に高さ 6px の進捗バー。進み具合の表示はこのバーと表の状態列が担い、右下の常駐パネルは `sm` 以上で引っ込める。

### Inputs / Fields
- **Style:** 高さ 36px(表の中の個別入力は 32px)、6px の角丸、1px の `input` の線、ダークでは `input/30` の地。ref を入れる欄は Geist Mono。
- **Focus:** 線を `ring` に替え、3px のリング(`ring/50`)。
- **Error / Disabled:** `aria-invalid` で線を `destructive`。未反映の個別入力は `border-warning`。無効時は不透明度 50%。
- **プレースホルダの候補:** `{next-patch}` などの候補は `muted/60` の地・1px の線・6px の角丸・12px の等幅のチップで、hover で線を `ring/60` に、文字を `foreground` に。

### Navigation
- **Sidebar:** `sidebar` の沈んだ地。上端に白い地の 32px の角丸に背景を透過したロゴを載せ(明暗のテーマとも白)、製品名(600)を添える。群のラベル(ワークスペース・一括操作・設定)は `muted-foreground`。項目はアイコン 16px + 14px の文字、選択中は `sidebar-accent` の地と強い文字、アイコンだけ `primary`。下端に接続中のプラットフォームとホスト(枠付きのアイコンの右下に 10px の接続の点。接続中は緑、未接続は灰色)。アイコン幅に畳める。
- **Header:** 48px、`background` の地と下端の 1px の線。パンくずは「群 › 画面」(群は灰色、画面は 500)。⌘K の検索は outline の 240px 幅のボタンに Kbd を右寄せ。
- **Mobile:** サイドバーはシートになり、パンくずは省く。

### Execution Progress(常駐パネル)
- `popover` の地、12px の角丸、強い影、表示時に 200ms の fade + slide-in。操作の画面で実行中のあいだは `sm` 以上で隠れ(進み具合は Execute Bar が出す)、他の画面にいるときと実行の完了後に現れる。実行中は primary の回転アイコン、「n / N 件」(完了数を 600)、高さ 6px の進捗バー、失敗があれば赤の注記。完了後は成否のアイコンと「成功 n 件 / 失敗 n 件」の行と、開閉できるリポジトリごとの結果(等幅 12px の行、最大高 14rem。操作の画面では表の行が結果を出すので畳んだ状態で始まる)と outline の「失敗分のみ再実行(n 件)」の行の、簡潔な2段。

### Confirmation Dialog(危険操作の確認)
- 実行の開始と失敗分のみの再実行はどちらも store `useExecution` の `beginRun()` を通り、操作の定義が確認を持つ種別だけ、ここで確認の待ちに入る。ページは種別で分岐せず、常駐する `ConfirmationDialog` が開く。
- **構成:** `popover` 系の地の中央のダイアログ(shadcn の `Dialog`、12px の角丸)。見出しは琥珀の警告アイコン + 「<操作名>を実行しますか」、説明は「危険操作です。」に影響を伝える1文。その下に `muted/40` の枠で「n 件のリポジトリを変更します」と変更の内容(等幅 13px の `現在 → 新しい値`。内容が複数あるときだけ件数を添える)、タイプ入力の操作名(等幅のチップ)と入力欄、右下に outline の「取り消す」と Destructive の「n 件に実行」。狭い画面ではボタンが縦に並び、入力欄とボタンが画面内に収まる。
- **Destructive の赤:** 実行のボタンだけ。操作名が完全に一致する(前後の空白・大文字小文字も区別する)まで無効。ダイアログの外(プレビューの表・実行バー・見出し)は状態の色の規則のままで、危険であることは文で伝える。
- **フォーカス:** 開いたとき入力欄へ移し、Esc と取り消しで閉じ、閉じたら開く前にフォーカスのあった要素へ戻す。

### Empty / Loading
- **Empty:** shadcn の `Empty` にアイコンの地付きのメディア、題と説明文。エラーではアイコンの地を `destructive/10` に。一覧画面では破線の枠。
- **Loading:** 表と同じ列の比率の `Skeleton` の行(状態の列は `rounded-full` のピル形)。ボタン内は回転するアイコン。

## Do's and Don'ts

### Do:
- **Do** 新しい色はダーク(`:root`)とライト(`html[data-theme="light"]`)の両方に同じ役割の oklch で定義する。
- **Do** 状態は `RowStatus` のピルで出し、対象=緑、注意=琥珀、対象外=灰色、処理中=primary の明滅、成功=緑(語は操作の定義から引く)、失敗=赤の語彙を守る。
- **Do** 対象外の理由は灰色を既定とし、作れない・衝突する理由だけを赤にする。
- **Do** ref・リポジトリ名・パスは Geist Mono(13px)、件数と時刻は `tabular-nums` で組む。
- **Do** 実行ボタンの文言と直前の1文に件数と対象を入れ、表の下端に貼り付ける。実行中は同じバーに進み具合を出し、常駐パネルで表の状態列を覆わない。
- **Do** 状態の動きは色の切り替え 200ms に留め、`motion-reduce` で止める。
- **Do** 操作部品は 6px、パネルは 12px、ピルと点は完全な円の角丸に揃える。

### Don't:
- **Don't** 緑を装飾・見出し・強調に使わない。主要操作・選択・対象/成功の状態だけに使う。
- **Don't** 「差分がない」などの情報としての対象外を赤や琥珀で塗らない。判定できないものを緑で塗らない。
- **Don't** 設定のカードを縦に積んでプレビューの表を画面の下へ押し出さない。
- **Don't** 面の区切りに影を使わない。強い影は画面をまたいで浮く常駐パネルだけ。
- **Don't** 見出し専用の表示書体や、大文字化・字間拡張のラベルを足さない。
