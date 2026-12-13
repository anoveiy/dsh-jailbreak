<#
  dsh-jailbreak 安装器（Windows）
  把便携包解到 %LOCALAPPDATA%\Programs\dsh-jailbreak，并把 bin 目录加入用户 PATH。
  不改动系统目录、不需要管理员权限。
#>
$ErrorActionPreference = 'Stop'

$src  = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA 'Programs\dsh-jailbreak'
$bin  = Join-Path $dest 'bin'

if ($src -ne $dest) {
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  robocopy $src $dest /E /NFL /NDL /NJH /NJS /np | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy 失败：$LASTEXITCODE" }
}

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($null -eq $userPath) { $userPath = '' }
if ($userPath -notlike "*$bin*") {
  [Environment]::SetEnvironmentVariable('Path', ($userPath.TrimEnd(';') + ';' + $bin).TrimStart(';'), 'User')
  Write-Host "已把 $bin 加入用户 PATH（重开终端生效）"
}

Write-Host "安装位置：$dest"
& (Join-Path $bin 'dsh.cmd') --version
Write-Host ''
Write-Host "用法：dsh web        （启动带 2 个插件的 Web 界面）"
Write-Host "      dsh jailbreak  （命令行 profile）"
