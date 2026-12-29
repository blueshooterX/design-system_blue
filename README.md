# design-system_blue

明るく淡い地に、濃紺・青紫・空色を使う業務アプリ向けのデザインシステムです。直線的で影を使わず、情報を密に並べても読みやすいことを重視しています。

CSS と JS を読み込むだけで使えます。クラス名と `MVFX` の呼び出し方は [design-system_sf](https://github.com/blueshooterX/design-system_sf) に揃えています。

## ファイル構成

| ファイル | 内容 |
| --- | --- |
| `tokens.css` | 色（明 / 暗）、文字、余白、寸法、動きのトークン |
| `components.css` | 部品（冒頭に一覧あり） |
| `effects.css` / `effects.js` | 背景の線、並べ替え、数字の変化などの演出 |
| `patterns.css` / `patterns.js` | 業務アプリ向けの追加部品。使うときだけ読み込む |
| `index.html` | 部品一覧のプレビュー（部品名で検索できる） |

## 読み込み

```html
<head>
    <!-- 配色はスタイル適用前に決める（ちらつき防止） -->
    <script>
        (function () {
            var mode = 'auto';
            try { mode = localStorage.getItem('myapp-theme') || 'auto'; } catch (e) { }
            var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
            document.documentElement.setAttribute('data-ui', mode === 'auto' ? (prefersLight ? 'light' : 'dark') : mode);
        })();
    </script>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=Noto+Sans+JP:wght@400;500;600&display=swap">
    <link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons">
    <link rel="stylesheet" href="tokens.css">
    <link rel="stylesheet" href="components.css">
    <link rel="stylesheet" href="effects.css">
</head>
<body>
    ...
    <script src="effects.js"></script>
</body>
```

- 明るい配色が既定です。`<html data-ui="dark">` で暗くなります。
- `<html data-density="compact">` で高密度になります。
- Google Apps Script では、各ファイルを `<style>` / `<script>` で囲んだ HTML ファイルにして `include()` してください。`effects.js` には、HtmlService が取り除く二重スラッシュを含めていません。

## デザインの決まり

アプリを作るとき（生成 AI に作らせるときも）は、次を守ると見た目が揃います。

1. **色は役割で使う。** `--strong` は見出しの数字や主要な線、`--accent` は選択と反応、`--c1`〜`--c4` は分類。赤（`--danger`）は危険と期限超過、`--now` は「今日」の線だけ。
2. **色を直接書かず、トークンを使う。** 直接書くと暗い配色で崩れる。
3. **影と大きな角丸を使わない。** 区切りは `--line` の細線と、`--card-hi` / `--selected` の淡い面で作る。
4. **3色の線（`--tri`）は「今ここ」の印。** 選択中のタブ、入力中の欄、確認画面の上端に限り、飾りには使わない。
5. **主ボタン（`.btn.primary`）は1つの場面に1つ。**
6. **状態は塗り方で示す。** 完了は塗りつぶし、進行中は経過分だけ塗り、予定は淡い面と枠線。
7. **背景の線（`data-flow`）は見出しの帯と空の状態だけ。** 表や入力欄の後ろには敷かない。
8. **本文は 14px、補足でも 12px 以上。**

## 追加した部品

```html
<!-- 見出しの帯。data-flow で背景の線が付く -->
<div class="page-band" data-flow>
    <h1 class="page-title">社内ポータル更改</h1>
    <p class="page-lead">1月29日 公開予定</p>
</div>

<!-- タブ -->
<div class="tabs">
    <button class="tab" aria-pressed="true">概要</button>
    <button class="tab" aria-pressed="false">日程</button>
</div>

<!-- 日程の棒。値はすべて 0〜100 -->
<div class="timeline" style="--today: 40">
    <i class="bar c2" style="--from: 37; --span: 21; --done: 12"></i>
</div>

<!-- 分類ラベル -->
<span class="chip c1">設計</span> <span class="chip danger">期限超過</span>
```

ほかに `.stats`（数値の並び）、`.steps`（件数の目盛り）、`.table`、`.notice`、`.empty` があります。使い方は `index.html` を参照してください。

## 業務アプリ向けの部品（patterns）

`components.css` の後に `patterns.css`、`effects.js` の後に `patterns.js` を読み込みます。動きのある部品は `data-` 属性を付けるだけで動きます。後から HTML を足したときは `DS.init(追加した要素)` を呼んでください。

| 分類 | 部品 |
| --- | --- |
| 移動と構成 | 画面の骨組み、パンくずリスト、告知バー、手順、ページ送り、開くメニュー、アコーディオン、階層、フッター |
| 入力 | 検索と条件、検索できる選択欄、タグ、日付、ひとつ選ぶ、数と範囲、単位付きの欄、ファイル、ログイン |
| 表示とグラフ | 推移、比較、内訳、時間帯の濃淡、予定表、人、項目と値、履歴、コード、差分 |
| 反応と安全 | ツールチップ、下から出る画面、元に戻せる通知、名前を入力する削除、まとめて操作、続いている処理、一部だけ失敗、読み込み中、404 |
| 業務の流れ | 承認、役割と権限、取り込む項目の対応、鍵の表示、コメント、やり取り、AIの回答 |

```html
<!-- 読みでも探せる選択欄。値は元の select に入る -->
<label for="dept">担当部署</label>
<select id="dept" data-combo>
    <option value="1" data-yomi="じょうほう">情報システム部</option>
</select>

<!-- 開くメニュー / 確認画面 / ツールチップ -->
<div class="dropdown">
    <button class="btn" data-menu="#m1">操作</button>
    <div class="menu" id="m1"><button class="menu-item">複製する</button></div>
</div>
<button class="btn" data-open="#modal1">削除</button>
<button class="icon-btn" aria-label="再読み込み" data-tip="最新の状態を読み込みます">...</button>
```

```js
DS.undo('1件をしまいました', () => restore());   // 元に戻すボタン付きの通知
DS.open('#modal1');  DS.close('#modal1');
DS.line('#chart', { values: [12, 18, 9], labels: ['月', '火', '水'], unit: '件' });
DS.month('#cal', { marks: { '2027/01/29': '公開' }, onPick: d => show(d) });
```

使い分けの決まり:

1. **元に戻せる操作は確認を出さず `DS.undo()`。** 確認画面は戻せない操作だけに使う。
2. **名前を入力する削除は、環境全体の削除のような重い操作だけ。**
3. **ボタンには「OK」ではなく「削除する」のように、何をするかを書く。**
4. **状態は色だけで示さず、文字や記号を添える。**
5. **権限やファイル形式の確認は、サーバー側でも必ず行う。** 画面の確認は補助にすぎない。
6. **AIが作った内容は、人が確かめるまで破線の枠と「確認前」で示す。**

部品の選定では [UI PATTERNS](https://envydesign.jp/patterns/) の分類を参考にしました。見た目とコードは独自のものです。

## 演出

```js
MVFX.settings.init({ key: 'myapp-fx' });
MVFX.theme.init({ key: 'myapp-theme' });

MVFX.pulse();                              // 背景の線を一度波打たせる（完了・保存時）
MVFX.count('#total', 42);                  // 数字を途中の値を通して変える
MVFX.toast('保存しました', { type: 'ok' });
MVFX.flash(row);                           // 変更した項目を知らせる
MVFX.flip(list, () => render(items));      // data-id の要素を滑らかに並べ替え

MVFX.sortable('#board', {                  // ドラッグ。Alt＋矢印キーでも移動できる
    onDrop: ({ item, to, toIndex }) => save(item, to, toIndex)
});

MVFX.settings.renderList('#settings');     // 演出の ON/OFF 一覧
```

`sortable` の項目には `.fx-sortable-item` を付けます。キー操作に対応するには `tabindex="0"` も付けてください。OS の「視差効果を減らす」が有効なとき、演出は初期状態で OFF になります。

## design-system_sf からの移行

3つの CSS と `effects.js`、フォントの読み込みを差し替えます。両方の `effects.js` を同時に読み込むことはできません。

- 文字と部品が大きくなります。詰めたい場合は `data-density="compact"` を使います。
- カードの優先度は、左の線ではなく上の短い線で示します。
- `lockOn`、`glitch`、`transfer`、`log`、`pop` などは、控えめな合図や通知に置き換わります。
- 重力モード、俯瞰、起動シーケンス、効果音、照準、走査は動きません。呼び出してもエラーにはなりません。
- `.reticle` は表示されません。`.fx-radar`、`.fx-trace`、`.fx-glare`、`.fx-flicker` は効果がありません。

## ライセンス

[MIT License](LICENSE)
