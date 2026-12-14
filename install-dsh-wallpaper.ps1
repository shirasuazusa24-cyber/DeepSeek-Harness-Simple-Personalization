#requires -Version 5.1
<#
  One-click installer for the DSH Personalization plugin (dsh-wallpaper).

  What it does:
    1. finds the plugin tarball next to this script (*.tgz)
    2. finds the DeepSeek Harness CLI (<install>\resources\runtime\cli\bin\dsh.cmd)
    3. picks the DSH profile (default: $env:DSH_PROFILE, else "desktop")
    4. runs:  dsh plugin --profile <profile> add <tgz>
       (that also registers the bundle in the profile manifest)

  Usage:
    install-dsh-wallpaper.cmd                  double-click
    install-dsh-wallpaper.cmd -DryRun          show what would happen, change nothing
    install-dsh-wallpaper.cmd -Restart         relaunch the app afterwards
    install-dsh-wallpaper.cmd -Package C:\path\to\pkg.tgz -DshProfile desktop

  Nothing is downloaded; the .tgz is installed from disk.
#>
[CmdletBinding()]
param(
    [Alias('Profile')]
    [string]$DshProfile = '',

    [string]$Package = '',
    [string]$DshCli = '',
    [switch]$DryRun,
    [switch]$Restart,
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'

function Step($text) { Write-Host "==> $text" -ForegroundColor Cyan }
function Ok($text)   { Write-Host "[ok] $text" -ForegroundColor Green }
function Warn($text) { Write-Host "[!]  $text" -ForegroundColor Yellow }
function Die($text)  { Write-Host "[x]  $text" -ForegroundColor Red; exit 1 }

function Get-AppProcesses {
    try {
        return @(Get-Process -ErrorAction SilentlyContinue | Where-Object {
            $_.ProcessName -like '*DeepSeek*' -and $_.Path
        })
    } catch {
        return @()
    }
}

function Resolve-PackagePath {
    if ($Package) {
        if (-not (Test-Path $Package)) { Die "Package not found: $Package" }
        return (Resolve-Path -LiteralPath $Package).Path
    }
    $here = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
    $found = @(Get-ChildItem -LiteralPath $here -Filter '*dsh-wallpaper*.tgz' -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending)
    if ($found.Count -eq 0) {
        Die "No *.tgz found next to this script. Put the package beside it, or pass -Package <path>."
    }
    return $found[0].FullName
}

function Resolve-DshCli {
    foreach ($candidate in @($DshCli, $env:DSH_CLI)) {
        if (-not $candidate) { continue }
        if (Test-Path -LiteralPath $candidate) { return (Resolve-Path -LiteralPath $candidate).Path }
        Die "dsh CLI not found: $candidate"
    }

    foreach ($process in (Get-AppProcesses)) {
        $appDir = Split-Path -Parent $process.Path
        $cli = Join-Path $appDir 'resources\runtime\cli\bin\dsh.cmd'
        if (Test-Path -LiteralPath $cli) { return $cli }
    }

    $roots = @()
    if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA 'Programs') }
    if ($env:ProgramFiles) { $roots += $env:ProgramFiles }
    if (${env:ProgramFiles(x86)}) { $roots += ${env:ProgramFiles(x86)} }
    foreach ($root in $roots) {
        if (-not (Test-Path -LiteralPath $root)) { continue }
        $dirs = @(Get-ChildItem -LiteralPath $root -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -like '*DeepSeek*' })
        foreach ($dir in $dirs) {
            $cli = Join-Path $dir.FullName 'resources\runtime\cli\bin\dsh.cmd'
            if (Test-Path -LiteralPath $cli) { return $cli }
        }
    }
    Die "Could not find the DeepSeek Harness CLI. Start the app once, or pass -DshCli '<app>\resources\runtime\cli\bin\dsh.cmd'."
}

function Resolve-ProfileName {
    if ($DshProfile) { return $DshProfile }
    if ($env:DSH_PROFILE) { return $env:DSH_PROFILE }

    $root = Join-Path $env:USERPROFILE '.dsh\profiles'
    $names = @()
    if (Test-Path -LiteralPath $root) {
        $names = @(Get-ChildItem -LiteralPath $root -Directory -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty Name)
    }
    if ($names.Count -eq 0) { return 'desktop' }
    if ($names.Count -eq 1) { return $names[0] }
    if ($names -contains 'desktop') { return 'desktop' }

    Write-Host "Profiles found: $($names -join ', ')"
    $answer = Read-Host "Which profile? [$($names[0])]"
    if (-not $answer) { return $names[0] }
    return $answer
}

# ---------------------------------------------------------------- main

$packagePath = Resolve-PackagePath
$cli = Resolve-DshCli
$profileName = Resolve-ProfileName
$appProc = @(Get-AppProcesses)

Step "Package : $packagePath"
Step "Profile : $profileName"
Step "DSH CLI : $cli"

$commandLine = "& `"$cli`" plugin --profile `"$profileName`" add `"$packagePath`""
Write-Host "    $commandLine"

if ($DryRun) {
    Write-Host ''
    Warn 'Dry run only - nothing was installed.'
    exit 0
}

if ($appProc.Count -gt 0) {
    Warn 'DeepSeek Harness is running. Installing while it runs can fail on locked files.'
    Write-Host '    Quit the app first (tray icon -> Quit), then run this script again.'
    if (-not $Yes) {
        $answer = Read-Host 'Continue anyway? [y/N]'
        if ($answer -notmatch '^(y|yes)$') {
            Write-Host ''
            Write-Host 'Cancelled. Nothing was changed.'
            exit 1
        }
    }
}

Step 'Installing (this runs pnpm inside the profile, it can take a minute)...'
& $cli plugin --profile $profileName add $packagePath
$code = $LASTEXITCODE

if ($code -ne 0) {
    Write-Host ''
    Die "Install failed (exit $code). If pnpm reported locked files, quit DeepSeek Harness completely and run this script again."
}

Write-Host ''
Ok "Installed into profile '$profileName'."

if ($Restart) {
    if ($appProc.Count -eq 0) {
        Warn 'DeepSeek Harness is not running. Start it manually, then open Settings -> Personalization.'
        exit 0
    }
    if (-not $Yes) {
        $answer = Read-Host 'Restart DeepSeek Harness now? [Y/n]'
        if ($answer -match '^(n|no)$') {
            Warn 'Skipped restart.'
            exit 0
        }
    }
    $exe = $appProc[0].Path
    Step 'Restarting DeepSeek Harness...'
    try {
        Get-AppProcesses | ForEach-Object { try { $_.Kill() } catch { } }
        Start-Sleep -Seconds 2
        Start-Process -FilePath $exe
        Ok 'Restarted. Open Settings -> Personalization.'
    } catch {
        Warn "Could not restart automatically: $($_.Exception.Message)"
        Write-Host "    Start it manually: $exe"
    }
    exit 0
}

Write-Host ''
Ok 'Done. Restart DeepSeek Harness, then open Settings -> Personalization.'
Write-Host '    Tip: run this script with -Restart to relaunch the app automatically.'
Write-Host '    Uninstall later:  dsh plugin --profile <profile> remove @local/dsh-wallpaper'
exit 0
