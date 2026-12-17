$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$workDir = Join-Path $projectRoot 'work'
$archive = Join-Path $workDir 'fogwatch-ec2.zip'

New-Item -ItemType Directory -Path $workDir -Force | Out-Null
$items = @('package.json', 'index.html', 'vite.config.js', 'README.md', 'server', 'src', 'deploy') |
  ForEach-Object { Join-Path $projectRoot $_ }

Compress-Archive -LiteralPath $items -DestinationPath $archive -Force
Write-Output "Created deployment package: $archive"
