# Install the two DSH plugins into the official DeepSeek Harness Desktop
# (Windows) "desktop" profile through the Desktop-bundled dsh command.

$ErrorActionPreference = 'Stop'
$ScriptDir = $PSScriptRoot

function Resolve-DshHome {
  $value = $env:DSH_HOME
  if ([string]::IsNullOrWhiteSpace($value)) {
    return (Join-Path $env:USERPROFILE '.dsh')
  }
  $value = $value.Trim()
  if ($value -eq '~') { return $env:USERPROFILE }
  if ($value.StartsWith('~/') -or $value.StartsWith('~\')) {
    return (Join-Path $env:USERPROFILE $value.Substring(2))
  }
  return [IO.Path]::GetFullPath($value)
}

function Get-CliFromDirectory {
  param([string]$Directory)
  if ([string]::IsNullOrWhiteSpace($Directory)) { return $null }
  try { $full = [IO.Path]::GetFullPath($Directory.Trim().Trim('"')) } catch { return $null }
  $candidate = Join-Path $full 'resources\runtime\cli\bin\dsh.cmd'
  if (Test-Path -LiteralPath $candidate) { return $candidate }
  return $null
}

function Find-DesktopCli {
  if (-not [string]::IsNullOrWhiteSpace($env:DSH_DESKTOP_CLI)) {
    $override = $env:DSH_DESKTOP_CLI.Trim().Trim('"')
    if (-not (Test-Path -LiteralPath $override)) {
      throw "DSH_DESKTOP_CLI 指向的路径不存在：$override"
    }
    return [IO.Path]::GetFullPath($override)
  }

  $candidates = New-Object 'System.Collections.Generic.List[string]'
  $registryRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  )
  if ($env:OS -eq 'Windows_NT') {
    foreach ($root in $registryRoots) {
      if (-not (Test-Path -LiteralPath $root)) { continue }
      foreach ($key in @(Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue)) {
        try {
          $props = Get-ItemProperty -LiteralPath $key.PSPath -ErrorAction SilentlyContinue
        } catch {
          continue
        }
        if ($null -eq $props) { continue }
        if ([string]$props.DisplayName -notlike '*DeepSeek Harness*') { continue }
        if (-not [string]::IsNullOrWhiteSpace([string]$props.InstallLocation)) {
          $candidates.Add(([string]$props.InstallLocation).Trim().Trim('"'))
        }
        foreach ($field in @($props.DisplayIcon, $props.UninstallString)) {
          if ([string]::IsNullOrWhiteSpace([string]$field)) { continue }
          $text = ([string]$field).Trim()
          if ($text.StartsWith('"')) {
            $end = $text.IndexOf('"', 1)
            if ($end -gt 1) { $text = $text.Substring(1, $end - 1) }
          } else {
            $text = ($text -split ',', 2)[0]
            $text = ($text -split '\s+', 2)[0]
          }
          if (-not [string]::IsNullOrWhiteSpace($text) -and (Test-Path -LiteralPath $text -PathType Leaf)) {
            $candidates.Add((Split-Path -Parent $text))
          }
        }
      }
    }
  }

  if ($env:LOCALAPPDATA) {
    $candidates.Add((Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness'))
    $candidates.Add((Join-Path $env:LOCALAPPDATA 'Programs\deepseek-harness'))
    $candidates.Add((Join-Path $env:LOCALAPPDATA 'Programs\DeepSeekHarness'))
  }
  if ($env:ProgramFiles) {
    $candidates.Add((Join-Path $env:ProgramFiles 'DeepSeek Harness'))
  }
  if (${env:ProgramFiles(x86)}) {
    $candidates.Add((Join-Path ${env:ProgramFiles(x86)} 'DeepSeek Harness'))
  }

  foreach ($candidate in $candidates) {
    $cli = Get-CliFromDirectory $candidate
    if ($cli) { return $cli }
  }
  return $null
}

function Test-DesktopRunning {
  param([string]$AppDirectory)
  if ([string]::IsNullOrWhiteSpace($AppDirectory)) { return $false }
  $separator = [IO.Path]::DirectorySeparatorChar
  $prefix = $AppDirectory.TrimEnd($separator) + $separator
  foreach ($process in @(Get-Process -ErrorAction SilentlyContinue)) {
    try { $path = $process.Path } catch { $path = $null }
    if ($path -and $path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
      return $true
    }
  }
  return $false
}

function Main {
  $pluginRoot = Join-Path $ScriptDir 'plugins'
  $pluginNames = @('dsh-jailbreak-v31', 'dsh-redteam-mode')

  $dshHome = Resolve-DshHome
  $profileDir = Join-Path $dshHome 'profiles\desktop'
  if (-not (Test-Path -LiteralPath (Join-Path $profileDir 'package.json'))) {
    throw "未找到官方客户端的 desktop profile：$profileDir\package.json。请先启动一次官方 DeepSeek Harness 桌面端，完全退出后再运行本脚本。"
  }

  $cli = Find-DesktopCli
  if ($null -eq $cli) {
    throw "未找到官方 DeepSeek Harness 桌面端。请先从 https://www.deepseek.com/download/ 安装最新版官方客户端。"
  }

  $appDir = Split-Path -Parent $cli
  foreach ($i in 1..4) {
    $appDir = Split-Path -Parent $appDir
  }
  if (Test-Path -LiteralPath (Join-Path $appDir 'DeepSeek Harness.exe')) {
    if (Test-DesktopRunning $appDir) {
      throw "官方 DeepSeek Harness 桌面端正在运行。请从托盘菜单完全退出客户端后，再重新运行本脚本。"
    }
  }

  $pluginsOut = Join-Path $dshHome 'plugins'
  New-Item -ItemType Directory -Force -Path $pluginsOut | Out-Null
  $pluginsOutFull = [IO.Path]::GetFullPath($pluginsOut)
  $separator = [IO.Path]::DirectorySeparatorChar
  $prefix = $pluginsOutFull.TrimEnd($separator) + $separator

  foreach ($name in $pluginNames) {
    $src = Join-Path $pluginRoot $name
    if (-not (Test-Path -LiteralPath (Join-Path $src 'package.json'))) {
      throw "安装包里缺少插件：$src"
    }
    $dst = [IO.Path]::GetFullPath((Join-Path $pluginsOutFull $name))
    if (-not $dst.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
      throw "拒绝写入未知路径：$dst"
    }
    if (Test-Path -LiteralPath $dst) {
      Remove-Item -LiteralPath $dst -Recurse -Force
    }
    Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
  }

  # The Desktop-bundled command resolves this same DSH_HOME.
  $env:DSH_HOME = $dshHome
  foreach ($name in $pluginNames) {
    $src = Join-Path $pluginsOutFull $name
    Write-Host "安装插件：$name"
    & $cli plugin --profile desktop add $src
    if ($LASTEXITCODE -ne 0) {
      throw "插件 $name 安装失败（退出码 $LASTEXITCODE）。请确认官方客户端已完全退出后重试。"
    }
  }

  $manifest = Get-Content -LiteralPath (Join-Path $profileDir 'package.json') -Raw | ConvertFrom-Json
  $dependencies = @()
  if ($manifest.dependencies) { $dependencies = @($manifest.dependencies.PSObject.Properties.Name) }
  $bundles = @()
  if ($manifest.dsh -and $manifest.dsh.profile -and $manifest.dsh.profile.bundles) {
    $bundles = @($manifest.dsh.profile.bundles)
  }
  foreach ($name in $pluginNames) {
    if ($dependencies -notcontains $name) {
      throw "安装后未在 profile 依赖里找到 $name。"
    }
    if ($bundles -notcontains $name) {
      throw "安装后未在 profile 启用 $name。请在官方客户端的插件页启用它，或重试安装脚本。"
    }
  }

  Write-Host ""
  Write-Host "安装完成。请重新打开官方 DeepSeek Harness 桌面端。"
  Write-Host "插件页应能看到 dsh-jailbreak-v31 与 dsh-redteam-mode；"
  Write-Host "在会话里可用 jb_status 确认，或打开「星辰破甲」控制台。"
}

try {
  Main
} catch {
  Write-Host ""
  Write-Host "安装失败：" -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
}
