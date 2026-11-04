# dotpx.com

日本語と英語に対応した静的サイトです
Node.jsの標準機能だけでHTMLを生成します
実行時のフレームワークと外部フォントは使いません

## ローカル表示

Node.js 22以降で実行します
依存パッケージのインストールは不要です

```sh
npm run dev
```

表示先は http://127.0.0.1:4173/ja/ です
英語版は http://127.0.0.1:4173/en/ です
文言とCSSの変更時には再生成されます
ブラウザーを再読み込みして確認します
生成スクリプトの変更後はサーバーを再起動します

## 文言を更新する

`src/content` 内でページごとに管理します
各ディレクトリーには `ja.json` と `en.json` を置きます

| ディレクトリー | 内容 |
| --- | --- |
| shared | 共通ナビゲーションとラベル |
| home | ホーム |
| chemicalmemo | Chemical memo |
| plantdiary | 草木帖 |
| birdcarediary | 鳥日記 |
| qrnow | 今すぐQR |
| marutosen | 丸と線 |
| issho | issho |
| ambient | ambient |
| privacy | プライバシーポリシー |
| terms | 利用規約 |
| ambient-data-deletion | ambientのデータ削除案内 |

タイトルと説明文と本文は同じ言語ファイルで管理します
文言を変えたら日英の両方を更新します
表示文言にエムダッシュとセミコロンとコロンと読点は使いません
URLとコード構文はこの制約の対象外です

## URLと自動言語判定

ホームは `/ja/` と `/en/` です
アプリ紹介は `/plantdiary/ja/` のような形式です
言語なしの入口だけブラウザーの言語設定で切り替わります
手動で選んだ言語は `dotpx.language` としてlocalStorageに保存します
言語別URLを直接開いた場合はその言語を優先します
保存が許可されない環境でも表示と切り替えができます
JavaScript無効時は英語本文と日英のリンクを表示します

アプリが使用する既存の法務URLは維持しています
ambientの個別条項は `#ambient` です
丸と線の個別条項は `#marutosen` です
`/ambient/` は日英の紹介ページへ案内します
Web版へのリンクとストアへのリンクは紹介ページ内にあります
ストアリンクには既存の公式バッジ画像を使います

## OGP画像

既存アイコンと文字をImageMagickで合成したPNGです
ImageGenは使用していません
生成済み画像を `assets/og` に保存しているため通常のビルドにImageMagickは不要です

文言やアイコンを変更したときはmacOS上で再生成します

```sh
npm run ogp
```

別環境ではImageMagickと日本語対応フォントを用意して `OGP_FONT` にフォントファイルの絶対パスを指定します

## 検証とビルド

```sh
npm test
npm run check
```

チェックでは生成済みHTMLのリンクと翻訳の整合性とSEO情報とOGP画像を検証します
公開する成果物は `dist` だけです
従来の画像は共有済みリンクの互換性を保つため元のURLでも配信します

## GitHub Pages

`.github/workflows/pages.yml` はmainへのpush時に検証と公開を実行します
pull requestでは検証だけを実行します
初回公開時にリポジトリーのPages設定でSourceをGitHub Actionsへ変更します
カスタムドメインは `CNAME` のdotpx.comを使用します
ローカル確認が終わるまでpushしません

法務文面は既存条項を元に日本語と英語をそろえています
ambientの保存期間と削除手順を保持しています
丸と線の保存と同期の説明を追加しています
公開前に運用と文面が一致することを確認します
