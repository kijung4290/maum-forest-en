param(
  [ValidateSet("patch", "minor", "major")]
  [string]$Bump = "patch"
)

$ErrorActionPreference = "Stop"

Write-Host "🌿 Starting automated Maum Forest release ($Bump)..." -ForegroundColor Green

# 1. Bump package.json version & create git commit + tag
npm version $Bump -m "chore(release): v%s"

$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$tag = "v$version"

# 2. Build Windows installer + portable + latest.yml
Write-Host "📦 Building Windows installer (v$version)..." -ForegroundColor Cyan
npm run dist:win

# 3. Push commit and tag to GitHub
Write-Host "🚀 Pushing source code and tag ($tag) to GitHub..." -ForegroundColor Cyan
git push origin main --follow-tags

# 4. Publish GitHub Release with auto-updater artifacts
Write-Host "🎉 Uploading installer and auto-update metadata (latest.yml) to GitHub Releases..." -ForegroundColor Cyan
gh release create $tag `
  "release/MaumForest-EN-Setup-$version.exe" `
  "release/MaumForest-EN-Setup-$version.exe.blockmap" `
  "release/MaumForest-EN-Portable-$version.exe" `
  "release/latest.yml" `
  --title "Maum Forest $tag" `
  --notes "Maum Forest (English Edition) $tag release. Installed apps update automatically."

Write-Host "✅ Released $tag! Installed desktop apps will auto-update on next launch." -ForegroundColor Green
