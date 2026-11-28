# WebGL 3D サンプル

ビルドや追加ライブラリなしで動作する静的ページです。WebGL 対応ブラウザーで回転する立方体を表示します。

## ローカルで確認

このディレクトリで次を実行し、表示された URL をブラウザーで開きます。

```sh
python3 -m http.server 8000
```

## GitHub Pages で公開

1. ファイルを `main` ブランチにコミットして GitHub にプッシュします。
2. GitHub のリポジトリで **Settings → Pages** を開きます。
3. **Build and deployment** の Source で **Deploy from a branch** を選び、ブランチを `main`、フォルダーを `/ (root)` に設定して保存します。
4. デプロイ後、Pages の設定画面に表示される URL にアクセスします。

リポジトリの設定や公開には、適切な権限が必要です。
